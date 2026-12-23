const { stage, unpack, work, out, run, copy, mkdir } = require('./release.cjs')
const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto')
const version = require('../package.json').version
const put = (name, data, mode = 0o644) => {
  mkdir(path.dirname(name))
  fs.writeFileSync(name, data, { mode })
}
const launcher =
  '[Desktop Entry]\nType=Application\nName=Mexpol AI\nIcon=mexpol-ai\nTerminal=false\nCategories=Utility;Education;\nStartupWMClass=mexpol-ai\n'
async function linux() {
  const root = path.join(work, 'debroot'),
    app = path.join(root, 'opt', 'mexpol-ai')
  await unpack('linux', 'x64', app)
  fs.renameSync(path.join(app, 'electron'), path.join(app, 'mexpol-ai'))
  await stage('linux', 'x64', path.join(app, 'resources'))
  fs.chmodSync(path.join(app, 'mexpol-ai'), 0o755)
  const desktop = path.join(root, 'usr/share/applications/mexpol-ai.desktop')
  put(desktop, launcher + 'Exec=/opt/mexpol-ai/mexpol-ai\n')
  copy('packaging/icon.png', path.join(root, 'usr/share/icons/hicolor/512x512/apps/mexpol-ai.png'))
  const control = path.join(work, 'control')
  put(
    path.join(control, 'control'),
    'Package: mexpol-ai\nVersion: ' +
      version +
      '\nSection: utils\nPriority: optional\nArchitecture: amd64\nMaintainer: Mexpol AI\nDepends: libgtk-3-0, libnss3, libxss1, libxtst6, libatspi2.0-0, libgbm1, libnotify4, libasound2, libsecret-1-0, xdg-utils\nRecommends: speech-dispatcher, espeak-ng\nDescription: Mexpol AI local machine reference and calculation assistant\n',
  )
  put(
    path.join(control, 'postinst'),
    '#!/bin/sh\nset -e\nchown root:root /opt/mexpol-ai/chrome-sandbox\nchmod 4755 /opt/mexpol-ai/chrome-sandbox\n',
    0o755,
  )
  put(path.join(work, 'debian-binary'), '2.0\n')
  for (const [name, folder] of [
    ['control.tar.gz', control],
    ['data.tar.gz', root],
  ])
    run('bsdtar', [
      '--format',
      'gnutar',
      '--uid',
      '0',
      '--gid',
      '0',
      '--uname',
      'root',
      '--gname',
      'root',
      '-czf',
      path.join(work, name),
      '-C',
      folder,
      '.',
    ])
  const deb = path.join(out, 'Mexpol-AI-Linux-amd64.deb')
  fs.rmSync(deb, { force: true })
  fs.writeFileSync(deb, '!<arch>\n')
  for (const name of ['debian-binary', 'control.tar.gz', 'data.tar.gz']) {
    const contents = fs.readFileSync(path.join(work, name))
    const hdr =
      name.padEnd(16) +
      '0'.padEnd(12) +
      '0'.padEnd(6) +
      '0'.padEnd(6) +
      '100644'.padEnd(8) +
      String(contents.length).padEnd(10) +
      '\u0060\n'
    if (hdr.length !== 60) throw Error('ar header')
    fs.appendFileSync(deb, hdr)
    fs.appendFileSync(deb, contents)
    if (contents.length % 2) fs.appendFileSync(deb, '\n')
  }
  const runtime = path.join(work, 'runtime-x86_64')
  if (!fs.existsSync(runtime))
    run('curl', [
      '-fLsS',
      'https://github.com/AppImage/type2-runtime/releases/download/continuous/runtime-x86_64',
      '-o',
      runtime,
    ])
  const prefix = fs.readFileSync(runtime)
  if (
    crypto.createHash('sha256').update(prefix).digest('hex') !==
    '617aa77314d57c8b8e4fae9c3f0b35af7b30d5529cb69e98f64f92510ed98a46'
  )
    throw Error('Check AppImage runtime release digest')
  const dir = path.join(work, 'AppDir')
  copy(app, path.join(dir, 'usr/lib/mexpol-ai'))
  copy('packaging/icon.png', path.join(dir, 'mexpol-ai.png'))
  copy('packaging/icon.png', path.join(dir, '.DirIcon'))
  put(path.join(dir, 'mexpol-ai.desktop'), launcher + 'Exec=mexpol-ai\n')
  put(
    path.join(dir, 'AppRun'),
    '#!/bin/sh\nset -eu\nHERE="$(dirname "$(readlink -f "$0")")"\nexec "$HERE/usr/lib/mexpol-ai/mexpol-ai" "$@"\n',
    0o755,
  )
  const target = path.join(out, 'Mexpol-AI-Linux-x86_64.AppImage')
  put(target, prefix, 0o755)
  run(process.env.MKSQUASHFS || 'mksquashfs', [
    dir,
    target,
    '-noappend',
    '-comp',
    'zstd',
    '-Xcompression-level',
    '12',
    '-all-root',
    '-no-progress',
    '-offset',
    String(prefix.length),
  ])
  const fd = fs.openSync(target, 'r+')
  fs.writeSync(fd, prefix, 0, prefix.length, 0)
  fs.closeSync(fd)
  fs.chmodSync(target, 0o755)
}
linux().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
