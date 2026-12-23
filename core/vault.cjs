const crypto = require('node:crypto'),
  fs = require('node:fs')
const { read, write, check } = require('./store.cjs')
const hex = (n) => crypto.randomBytes(n).toString('hex')
function derive(pass, salt) {
  check(typeof pass === 'string' && pass.length >= 12 && pass.length < 1024, 'passphrase')
  return crypto.scryptSync(pass, salt, 32, { N: 131072, maxmem: 256 * 1024 ** 2 })
}
function seal(data, pass) {
  const salt = hex(16),
    iv = hex(12),
    c = crypto.createCipheriv('aes-256-gcm', derive(pass, salt), Buffer.from(iv, 'hex'))
  const body = Buffer.concat([c.update(JSON.stringify(data)), c.final()]).toString('base64')
  return { salt, iv, body, tag: c.getAuthTag().toString('hex') }
}
function unseal(box, pass) {
  try {
    const c = crypto.createDecipheriv('aes-256-gcm', derive(pass, box.salt), Buffer.from(box.iv, 'hex'))
    check(box.tag.length === 32)
    c.setAuthTag(Buffer.from(box.tag, 'hex'))
    return JSON.parse(Buffer.concat([c.update(Buffer.from(box.body, 'base64')), c.final()]).toString())
  } catch {
    throw Error('passphrase')
  }
}
class Vault {
  constructor(file) {
    this.file = file
    this.meta = read(file, null)
  }
  entry(id) {
    return new (require('@napi-rs/keyring').Entry)('Mexpol AI', id, { linux: { store: 'secret-service' } })
  }
  load(pass) {
    if (this.values) return this.values
    const box = this.meta
    let id = box?.id ?? crypto.randomUUID()
    if (!box && pass) id = ''
    if (id) {
      try {
        const entry = this.entry(id)
        if (!box) entry.setPassword(hex(32))
        pass = entry.getPassword()
        check(pass)
      } catch {
        throw Error(box ? 'keychain' : 'fallback')
      }
    }
    check(pass, 'fallback')
    const values = box ? unseal(box, pass) : {}
    if (!box) {
      this.meta = { id, ...seal(values, pass) }
      write(this.file, this.meta)
    }
    this.pass = pass
    this.values = values
    return values
  }
  update(changes, pass) {
    const copy = { ...this.load(pass), ...changes }
    this.meta = { id: this.meta.id, ...seal(copy, this.pass) }
    write(this.file, this.meta)
    this.values = copy
  }
  clear() {
    if (this.meta?.id) {
      try {
        this.entry(this.meta.id).deleteCredential()
      } catch {
        throw Error('keychain')
      }
    }
    fs.rmSync(this.file, { force: true })
    this.meta = this.pass = this.values = null
  }
}
module.exports = { Vault, seal, unseal }
