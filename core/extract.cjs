const { check } = require('./store.cjs'),
  { catalog, ops } = require('./seed.cjs'),
  { ingest, pdf, tokens } = require('./documents.cjs')
const { llm, parse, prompt } = require('./llm.cjs'),
  { rank, embed, norm } = require('./search.cjs')
const { saveMachine } = require('./data.cjs'),
  { safeEvidence } = require('./agent.cjs')
const {
  observations,
  confidenceLimit,
  metadata,
  saveDraft,
  drafts,
  unlinked,
  reopen,
} = require('./manuals.cjs')
const fs = require('node:fs'),
  crypto = require('node:crypto')
const groups = {
  spindle: ['spindle_rpm_min', 'spindle_rpm_max', 'motor_power'],
  dimensions: ['max_tool_diameter', 'travel_x', 'travel_y', 'travel_z', 'coolant_pressure'],
  cutting: [],
}
const labels = ['en', 'de', 'pl'].map((l) => require('../locales/' + l + '.json'))
function schema(group, ids, materials) {
  const properties = { pageId: { type: 'string', enum: ids }, confidence: { type: 'number' } }
  if (group === 'cutting')
    Object.assign(properties, {
      operation: { type: 'string', enum: Object.keys(ops) },
      material: { type: 'string', enum: materials.map((x) => x.id) },
      vc: { type: 'number' },
      unit: { type: 'string', enum: ['m/min', 'ft/min'] },
    })
  else
    Object.assign(properties, { field: { type: 'string', enum: groups[group] }, value: { type: 'number' } })
  return {
    type: 'object',
    properties: {
      observations: {
        type: 'array',
        items: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false },
      },
    },
    required: ['observations'],
    additionalProperties: false,
  }
}
function blank(name = '') {
  return {
    id: crypto.randomUUID(),
    name,
    manufacturer: '',
    type: '',
    aliases: [],
    notes: [],
    fields: Object.fromEntries(
      Object.entries(catalog).map(([field, unit]) => [field, { unit, status: 'unknown', value: null }]),
    ),
    rows: [],
  }
}
function grounded(text, value) {
  return [...text.matchAll(/-?\d+(?:[.,]\d+)?/g)].some((m) => Number(m[0].replace(',', '.')) === value)
}
function apply(m, items, pages, group, materials) {
  const changes = []
  for (const item of items.slice(0, 100)) {
    const page = pages.find((x) => x.id === item?.pageId)
    const value = group === 'cutting' ? item?.vc : item?.value
    if (!page || !Number.isFinite(value) || value < 0 || !grounded(page.text, value)) continue
    const cap = confidenceLimit(page, item, materials)
    if (!cap) continue
    const source = { file: page.file, page: page.page, id: page.fileId }
    const confidence = Math.min(cap, Math.max(0, +item.confidence || 0))
    if (group === 'cutting') {
      const { vc, unit, operation, material } = item
      if (
        vc <= 0 ||
        !Object.hasOwn(ops, operation) ||
        !materials.some((x) => x.id === material) ||
        !['m/min', 'ft/min'].includes(unit) ||
        !page.text.toLowerCase().includes(unit)
      )
        continue
      const prev = m.rows.find((r) => r.material === material && r.operation === operation)
      if (prev && prev.vc === vc && prev.unit === unit) continue
      if (prev) {
        prev.confidence = 0
        prev.confirmed = false
      }
      m.rows.push({ vc, unit, operation, material, source, confidence: prev ? 0 : confidence })
      changes.push('rows')
    } else {
      const { field } = item
      if (!groups[group].includes(field)) continue
      const f = m.fields[field]
      if (
        f.status === 'ignored' ||
        (f.status === 'known' && f.source?.file === 'manual') ||
        (f.status === 'known' && f.value === value)
      )
        continue
      const unit = f.unit === 'rpm' ? /rpm|u\s*\/\s*min|obr\s*\/\s*min|min[-⁻]1/i : new RegExp(f.unit, 'i')
      if (!unit.test(page.text) && f.unit !== 'rpm') continue
      if (f.status === 'known' && f.value !== value) {
        if (f.conflicts?.some((c) => c.value === value)) continue
        f.confidence = 0
        f.confirmed = false
        ;(f.conflicts ??= []).push({ value, source })
      } else Object.assign(f, { value, status: 'known', confidence, source })
      changes.push(field)
    }
  }
  return changes
}
function excerpts(files) {
  return files
    .flatMap((f) =>
      f.chunks.map((c) => ({
        ...c,
        file: f.name,
        fileId: f.id,
        text: c.text.split('\n').filter(safeEvidence).join('\n'),
      })),
    )
    .filter((c) => c.text.trim())
}
async function extract(s, m, files, allowed, local = false) {
  const signal = s.controller?.signal
  const stopped = () => {
    check(!signal?.aborted, 'cancelled')
    s.guard()
  }
  const chunks = excerpts(files),
    materials = s.db.materials
  metadata(m, chunks)
  for (const page of chunks) {
    const items = observations(page, materials).filter((x) => !x.conflicting)
    for (const group of Object.keys(groups)) {
      const changes = apply(m, items, [page], group, materials)
      for (const field of changes)
        s.emit({ type: 'field_filled', field, data: field === 'rows' ? m.rows : m.fields[field] })
    }
  }
  if (!chunks.length || local) return m
  for (const [group, fields] of Object.entries(groups)) {
    stopped()
    s.emit({ type: 'group', group })
    const names = fields.map((k) => [k, catalog[k], ...labels.map((l) => l[k])])
    const query = fields.length
      ? names.flat().join(' ')
      : 'cutting speed Schnittgeschwindigkeit prędkość skrawania m/min vc drilling milling'
    const vector = (await embed(s, [query]))[0]
    const pages = [
      ...new Map([...rank(chunks, query, vector), ...chunks].map((c) => [c.id, c])).values(),
    ].slice(0, 6)
    const spec = schema(
      group,
      pages.map((c) => c.id),
      materials,
    )
    const payload = {
      group,
      fields: names,
      schema: spec,
      evidence: pages.map(({ id, text }) => ({ id, text })),
    }
    if (group === 'cutting') Object.assign(payload, { materials: materials.slice(0, 30), operations: ops })
    const messages = [
      { role: 'system', content: prompt('extractor.system') },
      { role: 'user', content: JSON.stringify(payload) },
    ]
    let items
    for (let retry = 0; retry < 2; retry++) {
      stopped()
      const r = await llm(s, 'extractor', messages, {
        signal,
        schema: spec,
        stream: false,
        allowed,
        max: 2000,
      })
      try {
        items = parse(r.message.content)?.observations
        check(Array.isArray(items))
        break
      } catch {
        messages.push({ role: 'user', content: 'Correct the response to the provided observations schema.' })
      }
    }
    stopped()
    check(Array.isArray(items), 'format')
    const changed = apply(m, items, pages, group, materials)
    for (const field of changed)
      s.emit({ type: 'field_filled', field, data: field === 'rows' ? m.rows : m.fields[field] })
    for (const field of fields)
      if (m.fields[field].status === 'unknown') s.emit({ type: 'question_needed', field })
  }
  return m
}
async function ocr(s, image, page, allowed) {
  s.emit({ type: 'scan', image, page })
  try {
    const r = await llm(
      s,
      'vision',
      [
        { role: 'system', content: prompt('vision.system') },
        {
          role: 'user',
          content: [
            { type: 'text', text: s.p.lang },
            { type: 'image_url', image_url: { url: image } },
          ],
        },
      ],
      { stream: false, allowed, max: 2200 },
    )
    const text = parse(r.message.content)?.text
    check(typeof text === 'string' && text.trim(), 'format')
    return text
  } finally {
    s.emit({ type: 'scan' })
  }
}
function init(s) {
  s.onLock = () => {
    s.packet = null
    s.importController?.abort()
  }
}
const handlers = {
  listDrafts(s) {
    return {
      drafts: drafts(s).map(({ machine, files }) => ({
        machine,
        files: files.map(({ chunks, ...f }) => ({ ...f, count: chunks.length })),
      })),
      loose: unlinked(s),
    }
  },
  async previewLoose(s, { hash }) {
    const image = await pdf(reopen(s, hash).data, null, 1)
    s.guard()
    return image
  },
  async extract(s, d) {
    const machine = d.machine || blank(d.name)
    check(machine?.id && !machine.sample && d.documents?.length && d.documents.length <= 20)
    const draft = drafts(s).find((v) => v.machine.id === machine.id)
    const files = draft?.files || [],
      added = [],
      errors = []
    s.controller?.abort()
    const controller = (s.importController = s.controller = new AbortController())
    const active = () => {
      s.guard()
      check(!controller.signal.aborted, 'cancelled')
    }
    try {
      for (const input of d.documents) {
        active()
        const doc = input.hash ? reopen(s, input.hash) : input
        check(doc.name.toLowerCase().endsWith('.pdf'))
        try {
          const f = await ingest(
            s,
            { ...doc, allowEmpty: true, scope: [machine.id], trust: 'official' },
            async (image, page) => {
              active()
              if (!d.local)
                try {
                  return await ocr(s, image, page, d.allowed)
                } catch {
                  active()
                }
              errors.push('needVision')
              return ''
            },
          )
          active()
          if (![...files, ...s.db.files].some((x) => x.hash === f.hash && x.scope.includes(machine.id)))
            files.push(f)
          const linked = [...files, ...s.db.files].find(
            (x) => x.hash === f.hash && x.scope.includes(machine.id),
          )
          if (f.chunks.length > linked.chunks.length) {
            if (files.includes(linked)) linked.chunks = f.chunks
            else {
              files.push({ ...linked, chunks: f.chunks })
              added.push(files.at(-1))
              saveDraft(s, { machine, files })
              continue
            }
          }
          added.push(linked)
          saveDraft(s, { machine, files })
        } catch (e) {
          active()
          errors.push(e.message)
        }
      }
      check(added.length, errors[0] || 'format')
      try {
        await extract(s, machine, added, d.allowed, d.local)
      } catch (e) {
        active()
        errors.push(e.message)
      }
      active()
      saveDraft(s, { machine, files })
      return {
        ...machine,
        importReport: {
          files: files.map(({ name, id, chunks }) => ({ name, id, count: chunks.length })),
          errors: [...new Set(errors)],
        },
      }
    } finally {
      if (s.controller === controller) s.controller = null
      if (s.importController === controller) s.importController = null
    }
  },
  async page(s, d) {
    const f = [...s.db.files, ...drafts(s).flatMap((x) => x.files)].find((f) => f.id === d.id)
    check(f && /^[a-f0-9]{64}$/.test(f.hash) && Number.isInteger(d.page) && d.page > 0)
    const data = await pdf(fs.readFileSync(s.file('files/' + f.hash)), null, d.page)
    s.guard()
    return data
  },
  async commitMachine(s, d) {
    const m = d.machine,
      draftId = m.id
    delete m.importReport
    const duplicate = s.db.machines.find((x) => norm(x.name) === norm(m.name))
    if (duplicate && duplicate.id !== m.id) check(d.merge, 'exists')
    const existing = s.db.machines.find((x) => x.id === m.id)
    if (existing) check(d.overwrite, 'exists')
    if (duplicate && d.merge) {
      check(!duplicate.sample, 'exists')
      m.id = duplicate.id
      m.sample = duplicate.sample
    }
    const files = drafts(s).find((x) => x.machine.id === draftId)?.files || []
    if (!existing && !duplicate && !files.length) check(d.manual)
    for (const f of [...Object.values(m.fields), ...m.rows])
      if (f.confidence < 0.8) check(f.confirmed, 'review')
    require('./data.cjs').validate(m)
    const db = structuredClone(s.db)
    for (const f of files) {
      const old = db.files.find((x) => x.id === f.id)
      if (old && old.hash === f.hash && old.scope.includes(m.id)) {
        old.chunks = f.chunks
        continue
      }
      f.scope = [m.id]
      db.files.push(f)
    }
    saveMachine({ db, guard: () => s.guard(), save() {} }, m, !!existing || !!duplicate)
    await require('./knowledge.cjs').approve(s, d, db)
    saveDraft(s, null, draftId)
    return m.id
  },
  discard(s, { id }) {
    saveDraft(s, null, id)
  },
  deleteMachine(s, { id }) {
    require('./transfer.cjs').backup(s)
    saveDraft(s, null, id)
    s.db.removedSources ??= []
    s.db.removedSources.push(
      ...s.db.files.filter((f) => f.scope.length === 1 && f.scope[0] === id && f.hash).map((f) => f.hash),
    )
    s.db.machines = s.db.machines.filter((m) => m.id !== id)
    s.db.qa = s.db.qa.filter((q) => q.machine !== id)
    delete s.db.sheets[id]
    s.db.files = s.db.files
      .filter((f) => !f.scope.includes(id) || f.scope.length > 1)
      .map((f) => ({ ...f, scope: f.scope.filter((k) => k !== id) }))
    s.save()
  },
  async draft(s, d) {
    const files = s.db.files.filter(
      (f) => !f.archived && (!d.machine ? !f.scope.length : f.scope.includes(d.machine)),
    )
    const evidence = excerpts(files)
      .slice(0, 8)
      .map(({ file, page, text }) => ({ file, page, text }))
    check(evidence.length, 'notFound')
    const out = await llm(
      s,
      'extractor',
      [
        { role: 'system', content: prompt('sheet') },
        { role: 'user', content: JSON.stringify({ language: s.p.lang, evidence }) },
      ],
      { allowed: d.allowed, stream: false, max: 1300 },
    )
    const text = parse(out.message.content).text
    check(typeof text === 'string' && tokens(text).length <= 800, 'contextFull')
    return text
  },
}
module.exports = { handlers, apply, extract, blank, groups, init, ocr }
