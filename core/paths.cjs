const fs = require('node:fs'),
  path = require('node:path')
const { read, write, check } = require('./store.cjs')
const owned = [
  'state.json',
  'auth.json',
  'vault.json',
  'backups',
  'files',
  'whisper',
  'logs',
  'before-reset.json',
  'machine-drafts.json',
  'eval',
]
function location(base, exe) {
  const marker = path.join(exe, 'portable')
  const pointer = path.join(base, 'location.json')
  const portable = fs.existsSync(marker)
  const dir = portable ? path.join(exe, 'MexpolData') : read(pointer, {}).dir || path.join(base, 'storage')
  return { marker, pointer, dir, portable }
}
function move(s, loc, to, portable) {
  s.guard()
  s.save()
  const target = portable ? path.join(path.dirname(loc.marker), 'MexpolData') : path.join(to, 'MexpolData')
  check(
    target !== s.dir &&
      !target.startsWith(s.dir + path.sep) &&
      (!fs.existsSync(target) || fs.readdirSync(target).length === 0),
    'exists',
  )
  fs.mkdirSync(target, { recursive: true })
  for (const name of owned)
    if (fs.existsSync(s.file(name)))
      fs.cpSync(s.file(name), path.join(target, name), { recursive: true, errorOnExist: true, force: false })
  check(read(path.join(target, 'auth.json')).pin.key === s.auth.pin.key)
  if (portable) fs.writeFileSync(loc.marker, 'Mexpol AI', { flag: 'wx' })
  else {
    write(loc.pointer, { dir: target })
    if (loc.portable) fs.unlinkSync(loc.marker)
  }
  const prev = s.dir
  s.dir = target
  loc.dir = target
  loc.portable = portable
  s.vault.file = s.file('vault.json')
  for (const name of owned) fs.rmSync(path.join(prev, name), { force: true, recursive: true })
}
function erase(s) {
  s.guard()
  s.lock()
  s.vault.clear()
  for (const c of s.requests) c.abort()
  for (const name of owned)
    for (const ext of ['', '.new']) fs.rmSync(s.file(name + ext), { force: true, recursive: true })
}
module.exports = { location, move, erase }
