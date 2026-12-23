const { Store, check, defaults, write } = require('./store.cjs')
const { Vault } = require('./vault.cjs')
const providers = require('./providers.cjs'),
  { roles, list } = require('./models.cjs')
const modules = [
  providers,
  require('./data.cjs'),
  require('./agent.cjs'),
  require('./voice.cjs'),
  require('./ratings.cjs'),
  require('./settings.cjs'),
  require('./transfer.cjs'),
  require('./extract.cjs'),
  require('./editor.cjs'),
  require('./knowledge.cjs'),
  require('./continuation.cjs'),
  require('./vision.cjs'),
  require('./drawings.cjs'),
]
function profile() {
  return {
    ...defaults,
    providers: [],
    roles: {},
    efforts: {},
    presets: [],
    local: false,
    restricted: false,
    retries: 1,
  }
}
class Application extends Store {
  init() {
    this.db.p = { ...profile(), ...this.p }
    this.requests = new Set()
    this.public = new Set(['homeModel'])
    this.vault = new Vault(this.file('vault.json'))
    this.handlers = {}
    for (const m of modules) {
      Object.assign(this.handlers, m.handlers)
      m.init?.(this)
      m.public?.forEach((k) => this.public.add(k))
    }
  }
  extra() {
    const out = { fallback: this.vault.meta?.id === '' && !this.vault.values }
    for (const m of modules) Object.assign(out, m.state?.(this))
    return out
  }
  run(op, d) {
    check(Object.hasOwn(this.handlers, op))
    return this.handlers[op](this, d)
  }
  validateStep(n) {
    if (n > 3) check(this.p.providers.length, 'addProvider')
    if (n > 5)
      check(
        list(this.p).some((m) => m.key === this.p.roles.agent),
        'chooseModel',
      )
  }
  homeModel(d) {
    if (typeof d.technical === 'boolean') this.p.technical = d.technical
    if (d.model) {
      check(
        list(this.p).some((m) => m.key === d.model),
        'chooseModel',
      )
      if (d.remember) this.p.roles.agent = d.model
      if (['low', 'medium', 'high'].includes(d.effort)) this.p.efforts[d.model] = d.effort
    }
  }
  settings(d) {
    const original = structuredClone(this.p)
    try {
      this.applySettings(d)
    } catch (e) {
      this.db.p = original
      this.bind?.()
      this.save()
      throw e
    }
  }
  applySettings(d) {
    const p = this.p
    for (const k of ['technical', 'restricted', 'local', 'leave']) if (typeof d[k] === 'boolean') p[k] = d[k]
    if (d.local) {
      for (const r of this.requests) r.abort()
      providers.assign(p)
    }
    if (['en', 'pl', 'de'].includes(d.lang)) p.lang = d.lang
    if (d.role) {
      check(roles.some((r) => d.role === r || d.role === r + 'Fallback'))
      check(
        !d.key ||
          list(p).some((m) => m.key === d.key && (!d.role.startsWith('embeddings') || m.hosting === 'local')),
      )
      p.roles[d.role] = d.key
    }
    if (d.presets) {
      check(
        Array.isArray(d.presets) &&
          d.presets.every(
            (x) =>
              typeof x.name === 'string' &&
              typeof x.model === 'string' &&
              ['low', 'medium', 'high'].includes(x.effort),
          ),
      )
      p.presets = d.presets
    }
    if (d.model) this.homeModel(d)
    for (const m of modules) m.settings?.(this, d)
  }
  async daily() {
    for (const p of this.p.providers)
      if (
        p.enabled &&
        p.consent &&
        Date.now() - p.refreshed > 86400000 &&
        (!this.p.local || p.hosting === 'local')
      )
        try {
          await providers.discover(this, p)
          providers.assign(this.p)
          this.save()
        } catch {}
  }
  async reset() {
    write(this.file('before-reset.json'), { ...this.db, p: undefined, profiles: undefined })
    this.vault.clear()
    delete this.db.profiles
  }
}
module.exports = { Application, profile }
