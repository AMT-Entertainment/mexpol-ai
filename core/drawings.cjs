const { library, matching } = require('./library.cjs')
const fs = require('node:fs'),
  crypto = require('node:crypto')
const { check } = require('./store.cjs'),
  { pdf } = require('./documents.cjs'),
  { norm, words } = require('./search.cjs')
const { llm, parse, prompt } = require('./llm.cjs')
const isDrawing = (f) => f.kind === 'drawing' && !f.archived
function find(db, q, machine) {
  const active = db.files.filter(
    (f) => isDrawing(f) && (!machine || !f.scope.length || f.scope.includes(machine)),
  )
  const n = ' ' + norm(q) + ' '
  const matches = active.map((f) => {
    const alias = [f.title, f.name.replace(/\.[^.]*$/, ''), ...f.tags.split(',')].map(norm).filter(Boolean)
    const exact = alias.map((a) => n.indexOf(' ' + a + ' ')).filter((i) => i >= 0)
    const score = words(n).filter(
      (w) =>
        !/^drawings?|zeichnung\w*|rysunk\w*|rysunek|show|zeig\w*|pokaz|the|page|blatt|pdf$/.test(w) &&
        alias.some((a) => (' ' + a + ' ').includes(' ' + w + ' ')),
    ).length
    return { f, pos: exact.length ? Math.min(...exact) : Infinity, score }
  })
  const all = /\b(all|alle|wszystkie)\b/.test(n)
  const exactMatch = matches.some((x) => x.pos < Infinity)
  const chosen = matches
    .filter((x) => all || x.pos < Infinity || (!exactMatch && x.score))
    .sort((a, b) => a.pos - b.pos || b.score - a.score)
  chosen.push(...matching(n, all).map((f) => ({ f })))
  const page = Number(q.match(/(?:page|seite|blatt|strona)\s*(\d+)/i)?.[1])
  return chosen.flatMap(({ f }) =>
    Array.from({ length: f.pages }, (_, i) => ({
      id: f.id,
      title: f.title,
      file: f.name,
      page: i + 1,
      pages: f.pages,
    })).filter((x) => !page || page === x.page),
  )
}
function summary(s) {
  return s.db.files
    .filter(isDrawing)
    .map(({ id, name, title, pages, tags, scope }) => ({ id, name, title, pages, tags, scope }))
    .concat(library.map(({ images, models, components, ...f }) => f))
}
async function render(s, { id, page = 1, large = false }) {
  const bundled = library.find((f) => f.id === id)
  const f = bundled || s.db.files.find((f) => f.id === id && isDrawing(f))
  check(
    f && (bundled || /^[0-9a-f]{64}$/.test(f.hash)) && Number.isInteger(page) && page >= 1 && page <= f.pages,
    'notFound',
  )
  const bytes = fs.readFileSync(
    bundled
      ? require('node:path').join(__dirname, 'plates', f.images[page - 1].id + '.jpg')
      : s.file('files/' + f.hash),
  )
  const width = large ? 3000 : 850
  if (f.mime === 'pdf') return pdf(bytes, null, page, width)
  const { loadImage, createCanvas } = require('@napi-rs/canvas')
  const img = await loadImage(bytes),
    scale = Math.min(1, width / Math.max(img.width, img.height))
  const c = createCanvas(
    Math.max(1, Math.round(img.width * scale)),
    Math.max(1, Math.round(img.height * scale)),
  )
  const ctx = c.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/png')
}
async function add(s, d) {
  const data = Buffer.from(d.data),
    mime = d.name.split('.').pop().toLowerCase(),
    title = d.title.trim()
  check(title && title.length < 160 && ['png', 'jpg', 'jpeg', 'webp', 'pdf'].includes(mime), 'format')
  check(data.length <= 64 * 1024 ** 2, 'tooLarge')
  check(d.scope.every((id) => s.db.machines.some((m) => m.id === id)))
  const hash = crypto.createHash('sha256').update(data).digest('hex')
  check(!s.db.files.some((f) => isDrawing(f) && f.hash === hash && norm(f.title) === norm(title)), 'exists')
  let pages = 1
  if (mime === 'pdf') {
    const canvas = require('@napi-rs/canvas')
    for (const k of ['DOMMatrix', 'ImageData', 'Path2D']) globalThis[k] ??= canvas[k]
    const mod = await import('pdfjs-dist/legacy/build/pdf.mjs')
    const task = mod.getDocument({ data: new Uint8Array(data), isEvalSupported: false, verbosity: 0 })
    try {
      pages = (await task.promise).numPages
      check(pages <= 300, 'tooLarge')
    } finally {
      await task.destroy()
    }
  } else {
    const magic = data.subarray(0, 12).toString('hex')
    check(/^89504e470d0a1a0a|^ffd8ff|^52494646........57454250/.test(magic), 'format')
    const image = await require('@napi-rs/canvas').loadImage(data)
    check(image.width * image.height < 80000000, 'tooLarge')
  }
  s.guard()
  const f = {
    id: crypto.randomUUID(),
    kind: 'drawing',
    mime,
    title,
    tags: String(d.tags || ''),
    scope: d.scope,
    name: d.name,
    hash,
    pages,
    chunks: [],
    lang: s.p.lang,
    trust: 'internal',
  }
  fs.mkdirSync(s.file('files'), { recursive: true })
  fs.writeFileSync(s.file('files/' + hash), data, { mode: 0o600 })
  s.db.files.push(f)
  s.save()
  return f.id
}
function layout(parts, items) {
  const used = new Set(),
    out = []
  if (!Array.isArray(parts)) return null
  const nums = items.flatMap((it) => (it.title + ' ' + it.page).match(/\d+/g) || [])
  for (const p of parts.slice(0, items.length * 3 + 2)) {
    if (
      typeof p?.text === 'string' &&
      p.text.length <= 240 &&
      !/[<>]|https?:|\b(rpm|bar|mm|kw|u\/min)\b/i.test(p.text) &&
      !(p.text.match(/\d+/g) || []).some((v) => !nums.includes(v))
    )
      out.push({ text: p.text })
    if (Number.isInteger(p?.drawing) && items[p.drawing] && !used.has(p.drawing)) {
      used.add(p.drawing)
      out.push({ drawing: p.drawing })
    }
  }
  return used.size === items.length && out.some((x) => x.text) ? out : null
}
async function present(s, q, id, t, key) {
  const items = find(s.db, q, id)
  let parts,
    metrics = []
  if (items.length && items.length <= 8 && key) {
    try {
      const r = await llm(
        s,
        'agent',
        [
          { role: 'system', content: prompt('drawings') },
          {
            role: 'user',
            content: JSON.stringify({
              language: s.p.lang,
              question: q,
              items: items.map(({ title, page }) => ({ title, page })),
            }),
          },
        ],
        { key, max: 1000 },
      )
      metrics.push(r.metrics)
      parts = layout(parse(r.message.content)?.parts, items)
    } catch (e) {
      if (s.controller?.signal.aborted) throw e
    }
  }
  parts ??= items.length
    ? [{ text: t.drawIntro }, ...items.map((it, i) => ({ drawing: i }))]
    : [{ text: t.drawMissing }]
  const text = parts
    .filter((p) => p.text)
    .map((p) => p.text)
    .join(' ')
  return {
    basis: 'drawings',
    headline: text,
    speak: text,
    parts,
    drawings: items,
    metrics,
    trace: [{ name: 'find_drawings', args: { query: q }, result: items }],
    machine: id,
  }
}
module.exports = {
  find,
  layout,
  present,
  handlers: { addDrawing: add, renderDrawing: render },
  public: ['renderDrawing'],
  state: (s) => ({ drawings: summary(s) }),
}
