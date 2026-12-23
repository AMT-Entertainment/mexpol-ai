const fs = require('node:fs')
fs.mkdirSync('bundle', { recursive: true })
fs.writeFileSync(
  'bundle/i18n.json',
  JSON.stringify(
    Object.fromEntries(
      fs
        .readdirSync('locales')
        .filter((x) => x.endsWith('.json'))
        .map((x) => [x.split('.')[0], require('./locales/' + x)]),
    ),
  ),
)
require('esbuild').buildSync({
  entryPoints: ['app/main.jsx'],
  bundle: true,
  outdir: 'bundle',
  loader: { '.woff2': 'file' },
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
})
for (const name of [
  'transformers.min.js',
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
])
  fs.copyFileSync('node_modules/@huggingface/transformers/dist/' + name, 'bundle/' + name)
fs.copyFileSync('app/whisper.js', 'bundle/whisper.js')
fs.copyFileSync('app/pcm.js', 'bundle/pcm.js')
