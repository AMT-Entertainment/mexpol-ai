const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto')
const { check, write, read } = require('./store.cjs'),
  { seal, unseal } = require('./vault.cjs')
const { zipSync, unzipSync, strToU8, strFromU8 } = require('fflate')
const { validate } = require('./data.cjs'),
  { provider } = require('./providers.cjs'),
  { tokens } = require('./documents.cjs')
const { shortcuts } = require('./shortcuts.cjs')
const uuid = crypto.randomUUID
const keys = [
  'machines',
  'materials',
  'files',
  'qa',
  'sheets',
  'changes',
  'reviews',
  'coverage',
  'regressions',
]
const validHash = (h) => /^[a-f0-9]{64}$/.test(h)
function migrate(data) {
  if (data.version === 1) {
    data.profile ??= data.settings
    data.version = 2
  }
  check(data.version === 2, 'format')
  return data
}
function snapshot(s, d) {
  const source = s.db,
    profile = structuredClone(s.p)
  const data = { version: 2, generatedBy: 'Mexpol AI', aiGenerated: true }
  if (d.settings) data.profile = profile
  if (d.providers) {
    data.providers = profile.providers.map(({ secret, consent, ...p }) => p)
    if (d.includeKeys) {
      const secrets = {}
      for (const x of s.p.providers) if (x.secret) secrets[x.id] = s.vault.load()[x.secret]
      data.secrets = seal(secrets, d.pass)
    }
  }
  delete profile.providers
  if (!d.presets) delete profile.presets
  if (d.machines) {
    for (const k of keys) data[k] = source[k]
    if (d.single) {
      const id = d.single
      data.machines = source.machines.filter((m) => m.id === id)
      data.sheets = Object.fromEntries(Object.entries(source.sheets).filter(([k]) => k === id))
      data.files = source.files.filter((f) => f.scope.includes(id)).map((f) => ({ ...f, scope: [id] }))
      for (const k of ['qa', 'changes', 'regressions']) data[k] = source[k].filter((q) => q.machine === id)
      if (d.machineFile) {
        data.machineFormat = 1
        data.materials = source.materials.filter((x) =>
          data.machines[0].rows.some((r) => r.material === x.id),
        )
      }
      data.coverage = []
      data.reviews = []
    }
    if (!d.sources) data.files = data.files.filter((f) => f.kind !== 'drawing').map(({ hash, ...f }) => f)
  }
  if (d.chats) data.chats = source.chats.filter((c) => !d.selected?.length || d.selected.includes(c.id))
  return data
}
function archive(s, d) {
  const data = snapshot(s, d),
    files = { 'manifest.json': strToU8(JSON.stringify(data)) }
  if (d.sources)
    for (const f of data.files || [])
      if (validHash(f.hash))
        files['sources/' + f.hash] = new Uint8Array(fs.readFileSync(s.file('files/' + f.hash)))
  const size = Object.values(files).reduce((a, v) => a + v.length, 0)
  check(size <= 300e6, 'tooLarge')
  return zipSync(files, { level: 3 })
}
function unpack(bytes, isJson = false) {
  check(bytes.byteLength <= 310e6, 'tooLarge')
  let size = 0,
    count = 0
  const files = isJson
    ? { 'manifest.json': new Uint8Array(bytes) }
    : unzipSync(new Uint8Array(bytes), {
        filter: (f) => {
          check(++count < 4096 && (size += f.originalSize) <= 300e6, 'tooLarge')
          check(f.name === 'manifest.json' || /^sources\/[0-9a-f]{64}$/.test(f.name), 'format')
          return true
        },
      })
  const data = migrate(
    JSON.parse(strFromU8(files['manifest.json']), (k, v) => {
      check(!['__proto__', 'constructor', 'prototype'].includes(k), 'format')
      return v
    }),
  )
  for (const m of data.machines || []) validate(m)
  for (const x of data.chats || [])
    check(
      typeof x.title === 'string' &&
        Array.isArray(x.turns) &&
        x.turns.every(
          (t) =>
            typeof t.question === 'string' &&
            typeof t.answer?.headline === 'string' &&
            Array.isArray(t.answer.trace),
        ),
      'format',
    )
  for (const [id, x] of Object.entries(data.sheets || {}))
    check(typeof x.text === 'string' && tokens(x.text).length <= 800 && Array.isArray(x.history), 'format')
  for (const f of data.files || []) {
    check(
      typeof f.name === 'string' &&
        Array.isArray(f.scope) &&
        f.chunks.every((c) => typeof c.text === 'string'),
      'format',
    )
    if (f.kind === 'drawing')
      check(
        f.hash &&
          typeof f.title === 'string' &&
          typeof f.tags === 'string' &&
          Number.isInteger(f.pages) &&
          f.pages > 0 &&
          f.pages <= 300 &&
          ['pdf', 'jpg', 'jpeg', 'png', 'webp'].includes(f.mime),
        'format',
      )
    if (f.hash) {
      check(validHash(f.hash), 'format')
      const bytes = files['sources/' + f.hash]
      check(bytes && crypto.createHash('sha256').update(bytes).digest('hex') === f.hash, 'format')
    }
  }
  for (const v of data.materials || [])
    check(typeof v.name === 'string' && v.aliases.every((a) => typeof a === 'string'), 'format')
  for (const q of data.qa || [])
    check(
      typeof q.answer === 'string' &&
        q.questions &&
        Object.values(q.questions).every((v) => typeof v === 'string'),
      'format',
    )
  for (const p of data.providers || []) {
    check(/^[0-9a-f-]{36}$/.test(p.id), 'format')
    provider(p, p)
  }
  if (data.profile) {
    const p = data.profile
    check(
      ['de', 'en', 'pl'].includes(p.lang) &&
        typeof p.name === 'string' &&
        Number.isFinite(p.minutes) &&
        p.minutes >= 1 &&
        p.minutes <= 120,
      'format',
    )
    check(
      Object.values(p.shortcuts || {}).every((k) => typeof k === 'string' && k.length < 60),
      'format',
    )
  }
  return { data, files }
}
const backups = (s) =>
  fs.existsSync(s.file('backups'))
    ? fs
        .readdirSync(s.file('backups'))
        .filter((k) => /^\d+-[a-f0-9-]+\.json$/.test(k))
        .sort()
        .reverse()
    : []
function backup(s) {
  const id = Date.now() + '-' + uuid() + '.json'
  write(s.file('backups/' + id), s.db)
  for (const file of backups(s).slice(10)) fs.unlinkSync(s.file('backups/' + file))
  return id
}
function merge(s, packet, d) {
  const { data, files } = packet,
    next = structuredClone(s.db),
    newKeys = {}
  const action = (k, id) => d.actions?.[k + ':' + id] || d.action || 'skip'
  const picked = (k, id) => d[k] && action(k, id) !== 'skip'
  function put(k, x, kind = k) {
    const target = next[k],
      i = target.findIndex((t) => t.id === x.id)
    if (i < 0) {
      target.push(x)
      return x.id
    }
    const mode = action(kind, x.id)
    if (mode === 'skip') return null
    if (mode === 'replace') {
      target[i] = x
      return x.id
    }
    const id = uuid()
    target.push({ ...x, id, ...(x.name ? { name: x.name + ' +' } : {}) })
    return id
  }
  if (d.settings && data.profile) {
    const raw = data.profile,
      old = next.p
    if (d.action !== 'replace') next.profiles.push(old)
    const p = { ...old }
    for (const k of Object.keys(old))
      if (
        Object.hasOwn(raw, k) &&
        typeof raw[k] === typeof old[k] &&
        !['providers', 'id', 'globalKey', 'browserOpt', 'providerOpt', 'debug', 'local'].includes(k)
      )
        p[k] = raw[k]
    p.id = uuid()
    p.shortcuts = { ...shortcuts, ...raw.shortcuts }
    p.globalKey = false
    p.browserOpt = false
    p.providerOpt = false
    p.local = old.local || !!raw.local
    p.providers = d.providers ? [] : structuredClone(old.providers)
    next.p = p
  }
  if (d.providers && data.providers) {
    const secrets = data.secrets && d.includeKeys ? unseal(data.secrets, d.pass) : {}
    for (const item of data.providers) {
      const p = provider({ ...item, consent: false }, item)
      const i = next.p.providers.findIndex((x) => x.id === item.id),
        mode = action('providers', item.id)
      if (i >= 0 && mode === 'skip') continue
      if (i >= 0 && mode !== 'replace') p.id = uuid()
      const sec = secrets[item.id]
      if (sec) {
        check(sec.url === p.url && typeof sec.key === 'string')
        p.secret = uuid()
        newKeys[p.secret] = sec
      }
      if (i >= 0 && mode === 'replace') next.p.providers[i] = p
      else next.p.providers.push(p)
    }
  }
  if (d.machines && data.machines) {
    const ids = new Map(),
      ignored = new Set()
    for (const m of data.machines) {
      const id = put('machines', m)
      if (id) ids.set(m.id, id)
      else ignored.add(m.id)
    }
    for (const mat of data.materials || [])
      if (!next.materials.some((v) => v.id === mat.id)) next.materials.push(mat)
    for (const [key, val] of Object.entries(data.sheets || {}))
      if (!ignored.has(key) && (key !== 'global' || !next.sheets.global || d.action === 'replace'))
        next.sheets[ids.get(key) || key] = val
    for (const k of ['qa', 'changes', 'regressions'])
      for (const x of data[k] || [])
        if (!ignored.has(x.machine)) {
          const row = { ...x, machine: ids.get(x.machine) || x.machine }
          if (k === 'changes') next.changes.push(row)
          else put(k, row, 'machines')
        }
    for (const f of data.files || []) {
      const scope = f.scope.filter((id) => !ignored.has(id)).map((id) => ids.get(id) || id)
      if (f.scope.length && !scope.length) continue
      put('files', { ...f, scope }, 'machines')
    }
    for (const x of data.reviews || []) put('reviews', x, 'machines')
    next.coverage = [...new Set([...next.coverage, ...(data.coverage || [])])]
  }
  if (d.chats) for (const c of data.chats || []) put('chats', c)
  check(next.p && typeof next.p.roles === 'object' && next.p.roles && Array.isArray(next.p.presets), 'format')
  if (d.dry)
    return { machines: next.machines.length, chats: next.chats.length, providers: next.p.providers.length }
  s.guard()
  backup(s)
  if (Object.keys(newKeys).length) s.vault.update(newKeys, d.vaultPass)
  if (d.machines)
    for (const [name, bytes] of Object.entries(files))
      if (name.startsWith('sources/')) {
        fs.mkdirSync(s.file('files'), { recursive: true })
        fs.writeFileSync(s.file('files/' + name.slice(8)), bytes, { mode: 0o600 })
      }
  write(s.file('state.json'), next)
  s.db = next
  s.bind?.()
  s.packet = null
}
function prune(s) {
  const cutoff = Date.now() - s.p.days * 86400000
  for (const chat of s.db.chats) chat.turns = chat.turns.filter((t) => t.at >= cutoff)
  s.db.chats = s.db.chats.filter((c) => c.turns.length)
}
function init(s) {
  s.db.profiles ??= []
  s.p.id ??= uuid()
  s.p.name ??= 'Mexpol AI'
  s.p.backupHours ??= 24
  prune(s)
  s.references = (id) => s.db.profiles.some((p) => p.providers.some((v) => v.secret === id))
  s.record = (turn, d) => {
    if (!s.p.history) return
    prune(s)
    let c = s.db.chats.find((x) => x.id === d.chat)
    if (!c) {
      c = { id: uuid(), title: turn.question.slice(0, 80), turns: [] }
      s.db.chats.unshift(c)
    }
    turn.chat = c.id
    c.turns.push(turn)
    c.at = turn.at
  }
  s.scheduled = () => {
    if (!s.auth.pin || !s.p.backupHours) return
    const prev = Number(backups(s)[0]?.split('-')[0] || 0)
    if (Date.now() - prev >= s.p.backupHours * 3600000) {
      prune(s)
      backup(s)
      if (s.db.schedule)
        fs.writeFileSync(
          path.join(s.db.schedule, 'Mexpol-' + Date.now() + '.mexpol'),
          archive(s, { settings: true, providers: true, machines: true, sources: true, presets: true }),
          { flag: 'wx', mode: 0o600 },
        )
    }
  }
}
function state(s) {
  return {
    chats: s.p.history
      ? s.db.chats.map((c) => ({ id: c.id, title: c.title, pinned: c.pinned, at: c.at }))
      : [],
    ...(s.open
      ? {
          profiles: [s.p, ...s.db.profiles].map(({ name, id }) => ({ name, id })),
          folder: s.dir,
          portable: s.location?.portable,
          backups: backups(s),
          schedule: s.db.schedule,
        }
      : {}),
  }
}
const handlers = {
  profile(s, d) {
    const a = s.db.profiles,
      i = a.findIndex((p) => p.id === d.id)
    if (d.action === 'delete') {
      check(i >= 0)
      a.splice(i, 1)
    } else if (d.action === 'switch') {
      check(i >= 0)
      for (const r of s.requests) r.abort()
      const old = s.p
      s.db.p = a.splice(i, 1, old)[0]
      s.bind?.()
    } else {
      check(d.name?.trim())
      if (d.action === 'rename') (i < 0 ? s.p : a[i]).name = d.name.trim()
      else {
        const p = structuredClone(i < 0 ? s.p : a[i])
        p.name = d.name.trim()
        p.id = uuid()
        if (d.action === 'create') {
          p.providers = []
          p.presets = []
          p.roles = {}
          p.efforts = {}
          p.shortcuts = { ...shortcuts }
          p.globalKey = false
        }
        a.push(p)
      }
    }
    s.save()
  },
  chat(s, d) {
    const c = s.db.chats.find((x) => x.id === d.id)
    check(c)
    if (d.action === 'delete') s.db.chats = s.db.chats.filter((x) => x !== c)
    else if (d.action === 'pin') c.pinned = !c.pinned
    else if (d.title?.trim()) c.title = d.title.trim().slice(0, 160)
    s.save()
  },
  readChat(s, d) {
    check(s.p.history)
    return s.db.chats.find((c) => c.id === d.id)?.turns || []
  },
  searchChats(s, d) {
    check(s.p.history)
    const q = String(d.query).toLowerCase()
    return s.db.chats
      .filter((c) =>
        [c.title, ...c.turns.flatMap((t) => [t.question, t.answer.headline, t.answer.answer_short])].some(
          (x) => x?.toLowerCase().includes(q),
        ),
      )
      .map((c) => c.id)
  },
  backup(s) {
    return backup(s)
  },
  restore(s, d) {
    check(backups(s).includes(d.id))
    const saved = read(s.file('backups/' + d.id))
    check(saved?.p)
    backup(s)
    saved.step = s.db.step
    s.db = saved
    s.save()
    s.bind?.()
  },
  preview(s, d) {
    const pack = unpack(d.data, d.json)
    s.packet = pack
    const { data } = pack
    return {
      profile: data.profile?.name,
      encrypted: !!data.secrets,
      ...Object.fromEntries(
        ['machines', 'providers', 'chats'].map((k) => [
          k,
          (data[k] || []).map((x) => ({
            id: x.id,
            name: x.name || x.title,
            conflict: (k === 'providers' ? s.p.providers : s.db[k]).some((y) => y.id === x.id),
          })),
        ]),
      ),
    }
  },
  import(s, d) {
    check(s.packet)
    return merge(s, s.packet, d)
  },
}
function settings(s, d) {
  if ([0, 1, 6, 12, 24, 168].includes(d.backupHours)) s.p.backupHours = d.backupHours
}
module.exports = {
  state,
  init,
  handlers,
  public: ['readChat', 'searchChats'],
  archive,
  snapshot,
  backup,
  migrate,
  merge,
  unpack,
  settings,
}
