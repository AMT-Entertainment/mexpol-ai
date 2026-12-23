const fs = require('node:fs'),
  crypto = require('node:crypto')
const { revision, files } = require('./whisper.json'),
  { request } = require('./providers.cjs'),
  { check } = require('./store.cjs')
const exists = (s, f) => fs.statSync(s.file('whisper/' + f.name), { throwIfNoEntry: false })?.size === f.size
async function download(s) {
  check(!s.p.local, 'localBlocked')
  const controller = new AbortController()
  s.requests.add(controller)
  const total = files.reduce((n, f) => n + f.size, 0)
  let bytes = 0
  fs.mkdirSync(s.file('whisper/onnx'), { recursive: true })
  s.emit({ type: 'network', name: 'Hugging Face', active: true, remote: true })
  try {
    for (const f of files) {
      if (exists(s, f)) {
        bytes += f.size
        continue
      }
      check(!s.p.local, 'localBlocked')
      const r = await fetch('https://huggingface.co/Xenova/whisper-tiny/resolve/' + revision + '/' + f.name, {
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(180000)]),
      })
      check(r.ok, 'offline')
      const chunks = []
      let size = 0,
        last = 0
      for await (const part of r.body) {
        chunks.push(part)
        size += part.length
        bytes += part.length
        check(size <= f.size)
        const percent = Math.round((100 * bytes) / total)
        if (last !== percent) {
          last = percent
          s.emit({ type: 'download', percent })
        }
      }
      const data = Buffer.concat(chunks)
      check(
        size === f.size && (!f.sha || crypto.createHash('sha256').update(data).digest('hex') === f.sha),
        'format',
      )
      const target = s.file('whisper/' + f.name)
      fs.writeFileSync(target + '.new', data)
      fs.renameSync(target + '.new', target)
    }
  } catch {
    throw Error(controller.signal.aborted ? 'cancelled' : 'downloadError')
  } finally {
    s.requests.delete(controller)
    s.emit({ type: 'network', active: false })
  }
}
const voice = {
  engine: 'auto',
  voices: {},
  speed: 1,
  pitch: 1,
  volume: 1,
  silence: 1.2,
  reviewSpeech: true,
  speak: true,
  hold: false,
  device: '',
  browserOpt: false,
  providerOpt: false,
  transcriber: 'whisper-large-v3-turbo',
  voiceProvider: '',
}
function init(s) {
  s.db.p = { ...voice, ...s.p }
}
function settings(s, d) {
  for (const [k, v] of Object.entries(voice))
    if (typeof d[k] === typeof v && d[k] != null) {
      if (typeof v === 'number') check(Number.isFinite(d[k]) && d[k] >= 0 && d[k] <= 10)
      if (k === 'engine') check(['auto', 'whisper', 'browser', 'providerSTT'].includes(d[k]))
      s.p[k] = d[k]
    }
}
async function transcribe(s, d) {
  check(s.p.providerOpt, 'audioNotice')
  const p = s.p.providers.find((x) => x.id === s.p.voiceProvider)
  check(p && p.consent, 'chooseModel')
  const data = Buffer.from(d.wav)
  check(data.length <= 2000000 && data.toString('ascii', 0, 4) === 'RIFF')
  const form = new FormData()
  form.append('file', new Blob([data], { type: 'audio/wav' }), 'speech.wav')
  form.append('language', s.p.lang)
  form.append('model', s.p.transcriber)
  return (await request(s, p, '/audio/transcriptions', form)).text
}
module.exports = {
  init,
  settings,
  voice,
  public: ['transcribe'],
  handlers: { download, transcribe },
  state: (s) => ({ whisper: files.every((f) => exists(s, f)) }),
}
