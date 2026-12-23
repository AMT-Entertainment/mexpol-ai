const { _electron } = require('playwright-core'),
  fs = require('fs'),
  path = require('path'),
  assert = require('assert/strict')
;(async () => {
  const dir = process.env.MEXPOL_VOICE_TEST
  assert(dir && fs.existsSync(path.join(dir, 'fixture.wav')))
  const temp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'mex-mic-'))
  fs.cpSync(path.join(dir, 'whisper'), path.join(temp, 'storage', 'whisper'), { recursive: true })
  const app = await _electron.launch({
    executablePath: process.env.MEXPOL_BINARY || undefined,
    args: [
      process.env.MEXPOL_BINARY ? '--user-data-dir=' + temp : '.',
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      '--use-file-for-fake-audio-capture=' + path.join(dir, 'fixture.wav') + '%noloop',
    ],
    env: { ...process.env, MEXPOL_TEST: temp },
  })
  try {
    const w = await app.firstWindow()
    w.on('console', (m) => console.log(m.text().slice(0, 200)))
    await w.waitForSelector('header')
    const data = fs.readFileSync(path.join(dir, 'fixture.wav')).toString('base64')
    const r = await w.evaluate(async (data) => {
      const audio = new AudioContext({ sampleRate: 16000 })
      const samples = (
        await audio.decodeAudioData(Uint8Array.from(atob(data), (x) => x.charCodeAt(0)).buffer)
      ).getChannelData(0)
      const worker = new Worker('bundle/whisper.js', { type: 'module' })
      return new Promise((resolve, reject) => {
        worker.onmessage = (e) => resolve(e.data)
        worker.onerror = (e) => reject(Error(e.message))
        worker.postMessage({ samples, language: 'english', id: 1 })
        setTimeout(() => reject(Error('timeout')), 60000)
      })
    }, data)
    console.log(r)
    assert.match(r.text, /maximum/i)
    await w.evaluate(async () => {
      const cmd = async (op, d) => {
        const r = await device.call(op, d)
        if (r.error) throw Error(r.error)
      }
      await cmd('enroll', { pin: '8291' })
      await cmd('confirm')
      await cmd('provider', {
        name: 'test',
        preset: 'Ollama',
        hosting: 'local',
        url: 'http://localhost:11434/v1',
        skip: true,
        consent: true,
        models: [{ id: 'gpt-oss-20b' }],
      })
      await cmd('sample')
      await cmd('step', { step: 13 })
    })
    await w.reload()
    await w.evaluate(async (data) => {
      const ctx = new AudioContext({ sampleRate: 16000 })
      const buffer = await ctx.decodeAudioData(Uint8Array.from(atob(data), (x) => x.charCodeAt(0)).buffer)
      navigator.mediaDevices.getUserMedia = async () => {
        await ctx.resume()
        const dest = ctx.createMediaStreamDestination(),
          src = ctx.createBufferSource()
        src.buffer = buffer
        src.connect(dest)
        src.start(ctx.currentTime + 0.3)
        return dest.stream
      }
    }, data)
    await w.locator('.orb').click()
    try {
      await w.waitForFunction(
        () => document.querySelector('.entry textarea')?.value.includes('maximum'),
        null,
        { timeout: 25000 },
      )
      console.log('Microphone to local transcript OK')
    } catch (e) {
      console.log((await w.locator('body').innerText()).slice(0, 600))
      throw e
    }
  } finally {
    await app.close()
    fs.rmSync(temp, { recursive: true, force: true })
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
