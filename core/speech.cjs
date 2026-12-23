function chunks(text) {
  const parts = []
  for (const sentence of text.match(/[^.!?]+[.!?]*\s*/g) || []) {
    let rest = sentence
    while (rest.length > 160) {
      const pos = rest.lastIndexOf(' ', 160),
        i = pos > 50 ? pos : 160
      parts.push(rest.slice(0, i))
      rest = rest.slice(i)
    }
    if (rest.trim()) parts.push(rest)
  }
  return parts
}
function wav(float) {
  const buf = new ArrayBuffer(44 + float.length * 2),
    view = new DataView(buf)
  function chars(offset, s) {
    Array.from(s).forEach((v, i) => view.setUint8(offset + i, v.charCodeAt(0)))
  }
  chars(0, 'RIFF')
  view.setUint32(4, buf.byteLength - 8, true)
  chars(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, 16000, true)
  view.setUint32(28, 32000, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  chars(36, 'data')
  view.setUint32(40, float.length * 2, true)
  float.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(v, 1)) * 32767, true))
  return buf
}
function engines(p, ready, browser) {
  const choices = []
  if (ready) choices.push('whisper')
  if (!p.local && p.browserOpt && browser) choices.push('browser')
  if (
    p.providerOpt &&
    p.providers.some((x) => x.enabled && x.id === p.voiceProvider && (!p.local || x.hosting === 'local'))
  )
    choices.push('providerSTT')
  if (p.engine === 'browser' && ready) return [...choices.filter((x) => x === 'browser'), 'whisper']
  return p.engine === 'auto' ? choices : choices.filter((x) => x === p.engine)
}
module.exports = { chunks, wav, engines }
