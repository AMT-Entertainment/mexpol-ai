const test = require('node:test'),
  assert = require('node:assert/strict')
const { chunks, wav, engines } = require('../core/speech.cjs')
const { normalize } = require('../core/normalize.cjs')
test('audio is PCM 16k mono and TTS chunks bounded', () => {
  const data = Buffer.from(wav(new Float32Array([0, 0.5, -1])))
  assert.equal(data.readUInt32LE(24), 16000)
  assert.equal(data.readUInt16LE(22), 1)
  assert.equal(data.readInt16LE(48), -32767)
  assert(chunks('a '.repeat(400)).every((x) => x.length <= 160))
  assert.equal(normalize('zwölf Millimeter Umdrehungen pro Minute'), '12 mm rpm')
})
test('voice opt-in and local restrictions', () => {
  const p = { engine: 'auto', providers: [{ id: 'p', enabled: true, hosting: 'eu' }], voiceProvider: 'p' }
  assert.deepEqual(engines(p, false, true), [])
  p.providerOpt = true
  p.browserOpt = true
  assert.deepEqual(engines(p, true, true), ['whisper', 'browser', 'providerSTT'])
  p.engine = 'browser'
  assert.deepEqual(engines(p, true, true), ['browser', 'whisper'])
  assert.deepEqual(engines(p, true, false), ['whisper'])
  p.local = true
  assert.deepEqual(engines(p, true, true), ['whisper'])
})
