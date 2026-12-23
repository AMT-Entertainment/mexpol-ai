const fs = require('node:fs'),
  crypto = require('node:crypto')
const { check } = require('./store.cjs'),
  { embed } = require('./search.cjs')
const tokens = (t) => require('gpt-tokenizer').encode(t)
function office(bytes, ext) {
  const { unzipSync, strFromU8 } = require('fflate')
  let sum = 0
  const files = unzipSync(bytes, {
    filter: (f) => {
      if (!/^(word\/document|xl\/(sharedStrings|worksheets\/sheet\d+))\.xml$/.test(f.name)) return false
      sum += f.originalSize
      check(sum < 50e6, 'tooLarge')
      return true
    },
  })
  const xml = (k) => strFromU8(files[k] || new Uint8Array())
  const plain = (t) =>
    t
      .replace(/<[^>]+>/g, '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
  if (ext === 'docx')
    return [plain(xml('word/document.xml').replaceAll('</w:p>', '\n').replaceAll('</w:tc>', '\t'))]
  const strings = Array.from(xml('xl/sharedStrings.xml').matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g), (m) =>
    plain(m[1]),
  )
  return Object.keys(files)
    .filter((k) => k.includes('worksheets'))
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    .map((k) =>
      xml(k)
        .split('</row>')
        .map((row) =>
          Array.from(row.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g), (m) => {
            const v = plain(m[2].replace(/<f\b[^>]*>[\s\S]*?<\/f>/g, ''))
            return m[1].includes('t="s"') ? strings[+v] : v
          }).join('\t'),
        )
        .join('\n'),
    )
}
async function pdf(bytes, ocr, preview, limit = 1800) {
  const canvas = require('@napi-rs/canvas')
  for (const k of ['DOMMatrix', 'ImageData', 'Path2D']) globalThis[k] ??= canvas[k]
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  const task = pdfjs.getDocument({
    data: new Uint8Array(bytes),
    isEvalSupported: false,
    useSystemFonts: true,
    verbosity: 0,
  })
  const doc = await task.promise
  const pages = []
  try {
    for (let i = preview || 1; i <= (preview || doc.numPages); i++) {
      const page = await doc.getPage(i)
      let text = preview
        ? ''
        : (await page.getTextContent()).items
            .map((x) => x.str + (x.hasEOL ? '\n' : ' '))
            .join('')
            .trim()
      if (!text) {
        const base = page.getViewport({ scale: 1 }),
          viewport = page.getViewport({ scale: Math.min(5, limit / Math.max(base.width, base.height)) })
        const img = canvas.createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height))
        await page.render({ canvasContext: img.getContext('2d'), viewport }).promise
        const data = img.toDataURL('image/png')
        if (preview) return data
        check(ocr, 'needVision')
        text = await ocr(data, i)
      }
      pages.push(text)
      page.cleanup()
    }
  } finally {
    await task.destroy()
  }
  return pages
}
async function ingest(
  s,
  { name, data, allowEmpty = false, local = false, scope = [], trust = 'unverified', lang = s.p.lang },
  ocr,
) {
  const bytes = Buffer.from(data)
  check(bytes.length && bytes.length <= 64 * 1024 ** 2, 'tooLarge')
  const ext = name.split('.').pop().toLowerCase()
  let pages
  if (ext === 'pdf') pages = await pdf(bytes, ocr)
  else if (['xlsx', 'docx'].includes(ext)) pages = office(bytes, ext)
  else if (['txt', 'md', 'csv'].includes(ext)) pages = [bytes.toString('utf8')]
  else if (['png', 'jpeg', 'jpg', 'webp'].includes(ext)) {
    check(ocr, 'needVision')
    pages = [
      await ocr('data:image/' + (ext === 'jpg' ? 'jpeg' : ext) + ';base64,' + bytes.toString('base64'), 1),
    ]
  } else throw Error('format')
  const chunks = [],
    id = crypto.randomUUID(),
    hash = crypto.createHash('sha256').update(bytes).digest('hex')
  for (const [i, page] of pages.entries()) {
    const seq = tokens(page)
    for (let j = 0; j < seq.length; j += 220) {
      check(chunks.length < 12000, 'tooLarge')
      chunks.push({
        id: crypto.randomUUID(),
        page: i + 1,
        text: require('gpt-tokenizer').decode(seq.slice(j, j + 250)),
      })
    }
  }
  check(chunks.length || allowEmpty, 'format')
  for (let j = 0; !local && j < chunks.length; j += 16) {
    s.guard()
    s.emit({ type: 'index', name, current: j, total: chunks.length })
    const vectors = await embed(
      s,
      chunks.slice(j, j + 16).map((c) => c.text),
    )
    if (!vectors.length) break
    vectors.forEach((v, k) => (chunks[j + k].vector = v))
  }
  s.guard()
  fs.mkdirSync(s.file('files'), { recursive: true })
  fs.writeFileSync(s.file('files/' + hash), bytes, { mode: 0o600 })
  return { id, name, hash, chunks, trust, scope, lang }
}
module.exports = { tokens, office, pdf, ingest }
