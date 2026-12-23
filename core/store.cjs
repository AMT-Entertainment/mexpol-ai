const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto')
function check(ok, msg = 'invalid') {
  if (!ok) throw Error(msg)
}
function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
  fs.writeFileSync(file + '.new', JSON.stringify(data, null, 2), { mode: 0o600, flush: true })
  fs.renameSync(file + '.new', file)
}
function read(file, init) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : init
}
function hash(value, salt = crypto.randomBytes(16).toString('hex')) {
  check(typeof value === 'string' && value.length <= 256)
  return { salt, key: crypto.scryptSync(value, salt, 32, { N: 32768, maxmem: 67108864 }).toString('hex') }
}
function matches(value, credential) {
  return (
    credential &&
    crypto.timingSafeEqual(Buffer.from(credential.key), Buffer.from(hash(value, credential.salt).key))
  )
}
const defaults = { lang: 'en', theme: 'light', technical: false, minutes: 5, leave: true }
class Store {
  constructor(dir, emit = () => {}) {
    this.dir = dir
    this.emit = emit
    this.until = 0
    this.auth = read(this.file('auth.json'), { fail: 0 })
    this.db = read(this.file('state.json'), { step: 0, p: { ...defaults }, machines: [], chats: [] })
    this.init?.()
  }
  file(name) {
    return path.join(this.dir, name)
  }
  save() {
    write(this.file('state.json'), this.db)
  }
  credential() {
    write(this.file('auth.json'), this.auth)
  }
  get p() {
    return this.db.p
  }
  get open() {
    return this.until > Date.now()
  }
  touch() {
    this.until = Date.now() + 60000 * (this.p.minutes || 5)
  }
  lock() {
    this.until = 0
    this.onLock?.()
  }
  guard() {
    check(this.open, 'locked')
  }
  state() {
    return {
      p: this.p,
      step: this.db.step,
      open: this.open,
      pin: !!this.auth.pin,
      confirmed: this.auth.confirmed,
      wait: this.auth.wait,
      platform: process.platform,
      ...this.extra?.(),
    }
  }
  verify(value, kind = 'pin') {
    const a = this.auth
    check(!(a.wait > Date.now()), 'blocked')
    if (!matches(value, a[kind])) {
      a.fail++
      if (a.fail >= 5) a.wait = Date.now() + 1000 * [30, 60, 300, 900, 3600][Math.min(a.fail - 5, 4)]
      this.credential()
      throw Error('wrong')
    }
    a.fail = 0
    a.wait = 0
    this.credential()
  }
  enroll(pin) {
    check(typeof pin === 'string' && (/^[0-9]{4,8}$/.test(pin) || pin.length >= 10))
    const code = crypto.randomBytes(15).toString('hex').match(/.{6}/g).join('-')
    this.auth = { pin: hash(pin), recovery: hash(code), fail: 0, confirmed: false }
    this.credential()
    this.touch()
    return code
  }
  async command(op, d = {}) {
    check(typeof op === 'string' && d && typeof d === 'object')
    switch (op) {
      case 'state':
        return this.state()
      case 'activity':
        if (this.open) this.touch()
        return
      case 'lock':
        this.lock()
        return
      case 'unlock':
        this.verify(d.pin)
        this.touch()
        return
      case 'enroll':
        check(!this.auth.pin)
        return this.enroll(d.pin)
      case 'recover':
        this.verify(d.code, 'recovery')
        return this.enroll(d.pin)
      case 'reset':
        check(d.phrase === 'RESET MEXPOL')
        await this.reset?.()
        this.lock()
        this.db.p = { ...defaults }
        this.db.step = 0
        this.init?.()
        this.save()
        this.auth = { fail: 0 }
        this.credential()
        return
      case 'setup':
        check(this.db.step < 13 && [0, 1, 2].includes(d.step))
        if (this.auth.pin) this.guard()
        if (/^(de|en|pl)$/.test(d.lang)) this.p.lang = d.lang
        if (typeof d.technical === 'boolean') this.p.technical = d.technical
        this.db.step = d.step
        this.save()
        return
    }
    if (this.public?.has(op)) return this.run(op, d)
    this.guard()
    this.touch()
    switch (op) {
      case 'change':
        this.verify(d.current)
        return this.enroll(d.pin)
      case 'confirm':
        this.auth.confirmed = true
        this.credential()
        return
      case 'step':
        check(
          this.auth.pin &&
            this.auth.confirmed &&
            Number.isInteger(d.step) &&
            d.step >= 0 &&
            d.step <= 13 &&
            this.db.step < 13,
        )
        this.validateStep?.(d.step)
        this.db.step = d.step
        this.save()
        if (d.step === 13) this.lock()
        return
      default:
        check(this.run)
        return this.run(op, d)
    }
  }
}
module.exports = { Store, check, read, write, defaults }
