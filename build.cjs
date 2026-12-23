const fs=require('node:fs')
fs.mkdirSync('bundle',{recursive:true})
fs.writeFileSync('bundle/i18n.json',JSON.stringify(Object.fromEntries(fs.readdirSync('locales').filter(x=>x.endsWith('.json')).map(x=>[x.split('.')[0],require('./locales/'+x)]))))
require('esbuild').buildSync({entryPoints:['app/main.jsx'],bundle:true,outdir:'bundle',loader:{'.woff2':'file'},minify:true,define:{'process.env.NODE_ENV':'"production"'}})
