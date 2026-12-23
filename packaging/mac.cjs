const { stage, unpack, work, out, run, copy, mkdir } = require('./release.cjs')
const fs = require('node:fs'),
  path = require('node:path')
const pkg = require('../package.json')
async function mac(arch) {
  const target = path.join(work, 'mac-' + arch)
  const app = path.join(target, 'Mexpol AI.app'),
    contents = path.join(app, 'Contents')
  mkdir(target)
  const temp = path.join(work, 'electron-' + arch)
  await unpack('darwin', arch, temp)
  if (fs.existsSync(app)) fs.rmSync(app, { recursive: true })
  fs.renameSync(path.join(temp, 'Electron.app'), app)
  await stage('darwin', arch, path.join(contents, 'Resources'))
  for (const file of ['LICENSE', 'LICENSES.chromium.html'])
    copy(path.join(temp, file), path.join(contents, 'Resources', file))
  const plist = path.join(contents, 'Info.plist')
  const set = (k, v) => run('plutil', ['-replace', k, '-string', v, plist])
  for (const k of ['CFBundleName', 'CFBundleDisplayName', 'CFBundleExecutable']) set(k, pkg.productName)
  set('CFBundleIdentifier', 'ai.mexpol.desktop')
  set('CFBundleVersion', pkg.version)
  set('CFBundleShortVersionString', pkg.version)
  set('NSMicrophoneUsageDescription', 'Mexpol AI · Voice questions / Sprachfragen / Pytania głosowe')
  set('NSCameraUsageDescription', 'Mexpol AI · Machine photos / Maschinenfotos / Zdjęcia maszyn')
  fs.renameSync(path.join(contents, 'MacOS/Electron'), path.join(contents, 'MacOS/Mexpol AI'))
  copy('packaging/icon.icns', path.join(contents, 'Resources/electron.icns'))
  run('codesign', ['--force', '--deep', '--sign', '-', app])
  run('codesign', ['--verify', '--deep', '--strict', app])
  if (!fs.existsSync(path.join(target, 'Applications')))
    fs.symlinkSync('/Applications', path.join(target, 'Applications'))
  run('hdiutil', [
    'create',
    '-ov',
    '-format',
    'UDZO',
    '-volname',
    'Mexpol AI',
    '-srcfolder',
    target,
    path.join(out, 'Mexpol-AI-macOS-' + arch + '.dmg'),
  ])
}
mac(process.argv[2] || process.arch).catch((e) => {
  console.error(e)
  process.exitCode = 1
})
