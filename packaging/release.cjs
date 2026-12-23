const fs = require('node:fs'),
  path = require('node:path'),
  cp = require('node:child_process'),
  crypto = require('node:crypto')
const pkg = require('../package.json')
const { downloadArtifact } = require('@electron/get')
const run = (bin, args, cwd = process.cwd()) =>
  cp.execFileSync(bin, args, {
    cwd,
    stdio: 'inherit',
    env: { ...process.env, COPYFILE_DISABLE: '1', ZERO_AR_DATE: '1' },
  })
const work = path.resolve('dist/work')
const out = path.resolve('dist')
const mkdir = (p) => fs.mkdirSync(p, { recursive: true })
const copy = (a, b) => fs.cpSync(a, b, { recursive: true, verbatimSymlinks: true })
async function unpack(platform, arch, target) {
  const version = require('electron/package.json').version,
    checksums = require('../node_modules/electron/checksums.json')
  const zip = await downloadArtifact({ platform, arch, version, checksums, artifactName: 'electron' })
  if (
    crypto.createHash('sha256').update(fs.readFileSync(zip)).digest('hex') !== checksums[path.basename(zip)]
  )
    throw Error('Electron checksum')
  mkdir(target)
  run('ditto', ['-x', '-k', zip, target])
}
async function stage(platform, arch, resources) {
  const dir = path.join(work, 'stage-' + platform + (arch === 'arm64' ? '-arm64' : ''))
  mkdir(dir)
  for (const name of [
    'package-lock.json',
    'package.json',
    'desktop.cjs',
    'desktop-transfer.cjs',
    'preload.cjs',
    'index.html',
    'bundle',
    'core',
    'locales',
    'prompts',
    'THIRD_PARTY_LICENSES',
    'SBOM.cdx.json',
    'SECURITY.md',
    'docs',
  ])
    if (fs.existsSync(name)) copy(name, path.join(dir, name))
  if (!fs.existsSync(path.join(dir, 'node_modules')) || process.env.CLEAN_DEPS)
    run(
      'npm',
      [
        'ci',
        '--os=' + platform,
        '--cpu=' + arch,
        '--libc=glibc',
        '--ignore-scripts',
        '--omit=dev',
        '--no-audit',
        '--no-fund',
      ],
      dir,
    )
  for (const k of [
    'gpt-tokenizer/esm',
    'gpt-tokenizer/src',
    'gpt-tokenizer/data',
    'pdfjs-dist/build',
    'pdfjs-dist/web',
    'pdfjs-dist/types',
    'pdfjs-dist/legacy/web',
    '@napi-rs/canvas-linux-x64-musl',
    '@napi-rs/keyring-linux-x64-musl',
  ]) {
    const p = path.join(dir, 'node_modules', k)
    if (fs.existsSync(p)) fs.rmSync(p, { recursive: true })
  }
  for (const p of fs.readdirSync(path.join(dir, 'node_modules'), { recursive: true }))
    if (/\.map$|\.d\.ts$/.test(p)) fs.unlinkSync(path.join(dir, 'node_modules', p))
  fs.writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify({ ...pkg, devDependencies: undefined, build: undefined, scripts: undefined }),
  )
  fs.rmSync(path.join(resources, 'default_app.asar'), { force: true })
  await require('@electron/asar').createPackageWithOptions(dir, path.join(resources, 'app.asar'), {
    unpack: '**/*.node',
  })
}
async function windows() {
  const dir = path.join(work, 'windows')
  await unpack('win32', 'x64', dir)
  const { NtExecutable, NtExecutableResource } = await import('pe-library'),
    { Resource, Data } = await import('resedit')
  const file = path.join(dir, 'electron.exe'),
    exe = NtExecutable.from(fs.readFileSync(file), { ignoreCert: true }),
    res = NtExecutableResource.from(exe)
  const icon = Data.IconFile.from(fs.readFileSync('packaging/icon.ico'))
  for (const g of Resource.IconGroupEntry.fromEntries(res.entries))
    Resource.IconGroupEntry.replaceIconsForResource(
      res.entries,
      g.id,
      g.lang,
      icon.icons.map((x) => x.data),
    )
  for (const vi of Resource.VersionInfo.fromEntries(res.entries)) {
    vi.setFileVersion(...pkg.version.split('.').map(Number), 0, 1033)
    vi.setProductVersion(...pkg.version.split('.').map(Number), 0, 1033)
    for (const lang of vi.getAllLanguagesForStringValues())
      vi.setStringValues(lang, {
        FileDescription: pkg.productName,
        ProductName: pkg.productName,
        CompanyName: pkg.author,
        OriginalFilename: 'Mexpol AI.exe',
      })
    vi.outputToResourceEntries(res.entries)
  }
  res.outputResource(exe)
  fs.writeFileSync(path.join(dir, 'Mexpol AI.exe'), Buffer.from(exe.generate()))
  fs.unlinkSync(file)
  await stage('win32', 'x64', path.join(dir, 'resources'))
  const removals = fs
    .readdirSync(dir, { recursive: true })
    .sort((a, b) => b.length - a.length)
    .filter((x) => x !== 'portable')
    .map(
      (x) =>
        (fs.statSync(path.join(dir, x)).isDirectory() ? 'RMDir' : 'Delete') +
        ' "$INSTDIR\\' +
        x.replaceAll('/', '\\') +
        '"',
    )
  fs.writeFileSync(path.join(work, 'uninstall.nsh'), removals.join('\n'))
  const marker = path.join(dir, 'portable')
  fs.rmSync(marker, { force: true })
  run('makensis', ['-V2', 'packaging/windows.nsi'])
  fs.writeFileSync(marker, 'Mexpol AI')
  const zip = path.join(out, 'Mexpol-AI-Windows-x64-Portable.zip')
  fs.rmSync(zip, { force: true })
  run('7z', ['a', '-tzip', '-mx=6', zip, '.'], dir)
}
module.exports = { stage, unpack, windows, work, out, run, copy, mkdir }
if (require.main === module)
  windows().catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
