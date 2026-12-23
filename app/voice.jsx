import React, { useEffect, useRef, useState } from 'react'
import { Mic, Square, Download, Volume2 } from 'lucide-react'
import { Button, useApp } from './ui'
import { Field, Notice } from './providers'
import { wav, chunks, engines } from '../core/speech.cjs'
const langCode = { en: 'en-GB', pl: 'pl-PL', de: 'de-DE' }
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
let worker,
  seq = 0,
  keepAlive,
  session = 0
const voices = (lang) =>
  speechSynthesis.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith(lang))
let speakingQueue
export function hush() {
  speakingQueue = null
  session++
  clearInterval(keepAlive)
  speechSynthesis.cancel()
  window.dispatchEvent(new CustomEvent('reading', { detail: false }))
}
export function speak(text, p, t, lang = p.lang, append = false) {
  if (append && speakingQueue) {
    speakingQueue.push(...chunks(text.replace(/\brpm\b/gi, t('rpmSpeak'))))
    return true
  }
  hush()
  const options = voices(lang),
    voice = options.find((v) => v.voiceURI === p.voices[lang]) || options[0]
  if (!voice) return false
  const queue = (speakingQueue = chunks(text.replace(/\brpm\b/gi, t('rpmSpeak')))),
    id = session
  function next() {
    if (session !== id) return
    if (!queue.length) return hush()
    const u = new SpeechSynthesisUtterance(queue.shift())
    Object.assign(u, { voice, lang: voice.lang, rate: p.speed, pitch: p.pitch, volume: p.volume })
    u.onend = next
    u.onerror = () => {
      if (id === session) hush()
    }
    speechSynthesis.speak(u)
  }
  window.dispatchEvent(new CustomEvent('reading', { detail: true }))
  keepAlive = setInterval(() => {
    if (speechSynthesis.speaking) {
      speechSynthesis.pause()
      speechSynthesis.resume()
    }
  }, 10000)
  next()
  return true
}
function offline(samples, lang) {
  worker ??= new Worker('bundle/whisper.js', { type: 'module' })
  const id = ++seq
  return new Promise((resolve, reject) => {
    const done = (e) => {
      if (e?.data && e.data.id !== id) return
      clearTimeout(timer)
      worker?.removeEventListener('message', done)
      worker?.removeEventListener('error', done)
      if (e?.data && !e.data.error) resolve(e.data.text)
      else {
        worker?.terminate()
        worker = null
        reject(Error('voiceError'))
      }
    }
    const timer = setTimeout(done, 60000)
    worker.addEventListener('message', done)
    worker.addEventListener('error', done)
    worker.postMessage({ id, samples, language: lang })
  })
}
export function useMic(receive) {
  const {
    state: { p, whisper, platform },
    t,
    setError,
    call,
  } = useApp()
  const [phase, F] = useState(''),
    [partial, T] = useState(''),
    [level, L] = useState(0),
    [engine, E] = useState(''),
    [reading, R] = useState(false)
  const ref = useRef(),
    choices = engines(p, whisper, Recognition)
  useEffect(() => {
    const read = (e) => R(e.detail)
    window.addEventListener('reading', read)
    return () => {
      window.removeEventListener('reading', read)
      ref.current?.cancel()
      hush()
    }
  }, [])
  function stop() {
    ref.current?.stop()
  }
  async function start() {
    if (ref.current) return
    hush()
    T('')
    setError('')
    if (!choices.length) return setError('needDownload')
    const capture = { stop: () => (capture.stopped = true), cancel: () => (capture.cancelled = true) }
    ref.current = capture
    const done = () => {
      if (ref.current === capture) {
        ref.current = null
        L(0)
        F('')
      }
    }
    async function use(index) {
      const name = choices[index]
      if (!name) {
        done()
        return setError('voiceError')
      }
      E(name)
      F('listen')
      if (name === 'browser') {
        let rec
        try {
          rec = new Recognition()
        } catch {
          return use(index + 1)
        }
        rec.lang = langCode[p.lang]
        rec.interimResults = true
        let text = '',
          failed = false
        capture.cancel = () => {
          capture.cancelled = true
          rec.abort()
        }
        capture.stop = () => {
          capture.stopped = true
          try {
            rec.stop()
          } catch {
            done()
          }
        }
        rec.onresult = (e) => {
          text = Array.from(e.results)
            .map((r) => r[0].transcript)
            .join(' ')
          T(text)
        }
        rec.onerror = () => (failed = true)
        rec.onend = () => {
          if (capture.cancelled) return
          if (failed) {
            if (capture.stopped) {
              done()
              return setError('noSpeech')
            }
            return use(index + 1)
          }
          done()
          if (text) receive(text)
          else setError('noSpeech')
        }
        try {
          rec.start()
        } catch {
          return use(index + 1)
        }
        return
      }
      let stream,
        audio,
        node,
        finished = false
      const cleanup = () => {
        finished = true
        stream?.getTracks().forEach((x) => x.stop())
        node?.disconnect()
        audio?.close()
        L(0)
      }
      capture.cancel = () => {
        capture.cancelled = true
        cleanup()
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: p.device ? { exact: p.device } : undefined,
            noiseSuppression: true,
            echoCancellation: true,
            autoGainControl: true,
          },
        })
        if (capture.cancelled || capture.stopped) {
          cleanup()
          done()
          return
        }
        audio = new AudioContext({ sampleRate: 16000 })
        await audio.audioWorklet.addModule('bundle/pcm.js')
        await audio.resume()
        const data = new Float32Array(16000 * 45)
        node = new AudioWorkletNode(audio, 'capture')
        let count = 0,
          last = 0,
          update = 0,
          preview = 0,
          transcribing = false
        capture.stop = async () => {
          if (finished) return
          cleanup()
          F('processing')
          if (!last || count < 2000) {
            done()
            return setError('noSpeech')
          }
          try {
            let text
            if (name === 'whisper') text = await offline(data.slice(0, count), p.lang)
            else {
              const r = await device.call('transcribe', { wav: wav(data.slice(0, count)) })
              if (r.error) throw Error(r.error)
              text = r.value
            }
            if (capture.cancelled) return
            done()
            T(text || '')
            if (text?.trim()) receive(text.trim())
            else setError('noSpeech')
          } catch (e) {
            if (!capture.cancelled) {
              if (index + 1 < choices.length) return use(index + 1)
              done()
              setError(e.message || 'voiceError')
            }
          }
        }
        node.port.onmessage = (e) => {
          if (finished) return
          const batch = e.data
          if (count + batch.length > data.length) return capture.stop()
          data.set(batch, count)
          count += batch.length
          const level = Math.sqrt(batch.reduce((a, x) => a + x * x, 0) / batch.length)
          if (level > 0.018) last = count
          if (count - update > 800) {
            L(Math.min(1, level * 8))
            update = count
          }
          if ((last && count - last > p.silence * 16000) || (!last && count > 160000)) return capture.stop()
          if (name === 'whisper' && last && !transcribing && count - preview > 48000) {
            preview = count
            transcribing = true
            offline(data.slice(Math.max(count - 160000, 0), count), p.lang)
              .then((text) => {
                if (!finished) T(text)
              })
              .catch(() => {})
              .finally(() => (transcribing = false))
          }
        }
        stream.getAudioTracks()[0].onended = () => capture.stop()
        audio.createMediaStreamSource(stream).connect(node)
        node.connect(audio.destination)
      } catch {
        cleanup()
        done()
        if (!capture.cancelled) setError('mic' + platform)
      }
    }
    await use(0)
  }
  return {
    start,
    stop,
    toggle: () => (ref.current ? stop() : start()),
    phase,
    partial,
    level,
    reading,
    engine: engine || choices[0],
  }
}
export function VoiceSettings() {
  const {
    state: { p, whisper, platform },
    t,
    call,
    set,
    setError,
  } = useApp()
  const [available, V] = useState(voices(p.lang)),
    [devices, D] = useState([]),
    [percent, P] = useState(null),
    [result, T] = useState('')
  const mic = useMic(T)
  useEffect(() => {
    const update = () => V(voices(p.lang))
    update()
    speechSynthesis.addEventListener('voiceschanged', update)
    return () => speechSynthesis.removeEventListener('voiceschanged', update)
  }, [p.lang])
  useEffect(() => {
    const update = () =>
      navigator.mediaDevices
        .enumerateDevices()
        .then((items) => D(items.filter((x) => x.kind === 'audioinput' && x.deviceId)))
    update()
    navigator.mediaDevices.addEventListener('devicechange', update)
    return () => navigator.mediaDevices.removeEventListener('devicechange', update)
  }, [mic.phase])
  useEffect(
    () =>
      device.subscribe((e) => {
        if (e.type === 'download') P(e.percent)
      }),
    [],
  )
  const field = (k, type, options, extra = {}) => (
    <Field
      key={k}
      label={k}
      value={p[k]}
      type={type}
      options={options}
      on={(v) => set({ [k]: v })}
      {...extra}
    />
  )
  const provider = p.providers.find((v) => v.id === p.voiceProvider)
  return (
    <div className="card stack">
      {field('engine', 'text', ['auto', 'whisper', 'browser', 'providerSTT'])}
      <small>{mic.engine ? t(mic.engine) : t('needDownload')}</small>
      {!whisper && (
        <>
          <Button
            icon={Download}
            label="download"
            disabled={p.local || percent !== null}
            onClick={async () => {
              P(0)
              await call('download')
              P(null)
            }}
          />
          {p.local && <small>{t('localBlocked')}</small>}
          {percent != null && <progress value={percent} max="100" />}
        </>
      )}
      {field('device', 'text', [
        { id: '', name: t('auto') },
        ...devices.map((d, i) => ({ id: d.deviceId, name: d.label || t('device') + ' ' + (i + 1) })),
      ])}
      <div className="row">
        <Button label={mic.phase || 'testMic'} icon={mic.phase ? Square : Mic} onClick={mic.toggle} />
        <meter min={0} max={1} value={mic.level} />
      </div>
      <output>{mic.partial || result}</output>
      <Field
        label="voice"
        options={[{ id: '', name: t('auto') }, ...available.map((v) => ({ id: v.voiceURI, name: v.name }))]}
        value={p.voices[p.lang]}
        on={(v) => set({ voices: { ...p.voices, [p.lang]: v } })}
      />
      {!available.length ? (
        <div className="note">
          {t('noVoices')} {platform === 'linux' && <pre>sudo apt install speech-dispatcher espeak-ng</pre>}
        </div>
      ) : (
        <Button icon={Volume2} label="play" onClick={() => speak(t('voiceSample'), p, t)} />
      )}
      <div className="grid">
        {['speed', 'pitch', 'volume', 'silence'].map((k) =>
          field(k, 'range', null, {
            min: k === 'volume' ? 0 : 0.4,
            max: k === 'volume' ? 1 : k === 'silence' ? 5 : 2,
            step: 0.1,
            on: (v) => set({ [k]: Number(v) }),
            children: p[k].toLocaleString(p.lang),
          }),
        )}
      </div>
      {['reviewSpeech', 'speak', 'hold'].map((k) => field(k, 'checkbox'))}
      <details open={p.engine === 'browser' || p.engine === 'providerSTT'}>
        <summary>{t('advanced')}</summary>
        <p>{t('audioNotice')}</p>
        {field('browserOpt', 'checkbox', null, { disabled: p.local || !Recognition })}
        {field('voiceProvider', 'text', [
          { id: '', name: t('none') },
          ...p.providers.map((x) => ({ id: x.id, name: x.name })),
        ])}
        {provider && <Notice p={provider} />}
        {field('transcriber')}
        {field('providerOpt', 'checkbox', null, { disabled: !provider })}
      </details>
    </div>
  )
}
