const { check } = require('./store.cjs'),
  { shortcuts, preferences, numeric, options } = require('./shortcuts.cjs')
const fs = require('node:fs')
function init(s) {
  s.db.p = { ...preferences, shortcuts: { ...shortcuts }, ...s.p }
  s.db.p.shortcuts = { ...shortcuts, ...s.p.shortcuts }
}
function settings(s, d) {
  const p = s.p
  for (const [k, v] of Object.entries(preferences))
    if (Object.hasOwn(d, k)) {
      check(typeof d[k] === typeof v)
      if (numeric[k]) check(Number.isFinite(d[k]) && d[k] >= numeric[k][0] && d[k] <= numeric[k][1])
      if (options[k]) check(options[k].includes(d[k]))
      p[k] = d[k]
    }
  if (d.shortcuts) {
    const used = new Set()
    for (const k of Object.keys(shortcuts)) {
      const v = d.shortcuts[k]
      check(typeof v === 'string' && v.length < 60 && (!v || !used.has(v)), 'keyFailed')
      used.add(v)
    }
    p.shortcuts = Object.fromEntries(Object.keys(shortcuts).map((k) => [k, d.shortcuts[k]]))
  }
  if (d.shortcuts || d.globalKey != null) {
    try {
      s.bind?.()
    } catch {
      p.globalKey = false
      s.save()
      throw Error('keyFailed')
    }
  }
  if (d.minutes) s.touch()
  if (d.materials) {
    check(
      Array.isArray(d.materials) &&
        d.materials.every(
          (v) => /^[\w-]+$/.test(v.id) && v.name.trim() && v.aliases.every((a) => typeof a === 'string'),
        ),
    )
    check(s.db.machines.every((m) => m.rows.every((r) => d.materials.some((v) => v.id === r.material))))
    s.db.materials = d.materials
  }
}
function checkDevice(s) {
  s.save()
  return {
    version: require('../package.json').version,
    platform: process.platform,
    arch: process.arch,
    os: require('os').release(),
    electron: process.versions.electron,
    db: true,
    pin: !!s.auth.pin,
    providers: s.p.providers.length,
    machines: s.db.machines.length,
  }
}
function log(s, type) {
  if (!s.p.debug) return
  fs.mkdirSync(s.file('logs'), { recursive: true })
  const file = s.file('logs/events.txt')
  if (fs.statSync(file, { throwIfNoEntry: false })?.size > 500000) fs.truncateSync(file)
  fs.appendFileSync(file, new Date().toISOString().slice(0, 10) + ' ' + type + '\n')
}
module.exports = {
  init,
  settings,
  log,
  handlers: {
    checkDevice,
    clearHistory(s) {
      s.db.chats = []
      s.last = null
      s.save()
    },
  },
  state: (s) => ({ version: require('../package.json').version }),
}
