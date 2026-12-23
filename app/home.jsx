import React, { useEffect, useState, useRef } from 'react'
import { Chats } from './transfer'
import { RequestCard } from './continuation'
import { Photo, Scan } from './photo'
import { Rating } from './rating'
import { Headline, Type } from './motion'
import { createPortal } from 'react-dom'
import {
  Calculator,
  FileImage,
  ImagePlus,
  History,
  Volume2,
  VolumeX,
  MessageSquarePlus,
  Mic,
  Send,
  Square,
  Wrench,
  Factory,
  ChevronDown,
  ChevronRight,
  Check,
  Loader2,
  BookOpen,
  AudioLines,
} from 'lucide-react'
import { useApp, Button, Modal, Brand } from './ui'
import { Picker, Field } from './providers'
import { useMic, speak, hush } from './voice'
import { list } from '../core/models.cjs'
export function Effort({ model, admin = false }) {
  const {
    t,
    state: { p },
    call,
  } = useApp()
  const levels = ['low', 'medium', 'high'],
    value = p.efforts[model] || 'medium'
  const change = (d) => call(admin ? 'settings' : 'homeModel', d)
  const disabled = p.restricted && !admin
  return (
    <div className="efforts">
      {list(p).find((m) => m.key === model)?.effort && (
        <div className="slider">
          <input
            type="range"
            min="0"
            max="2"
            step="1"
            value={levels.indexOf(value)}
            aria-label={t('effort')}
            aria-valuetext={t(value)}
            disabled={disabled}
            onChange={(e) => change({ model, effort: levels[e.target.value] })}
          />
          <div>
            {levels.map((l) => (
              <span key={l}>{t(l)}</span>
            ))}
          </div>
        </div>
      )}
      <Button
        className="technical"
        label="technical"
        aria-pressed={p.technical}
        icon={Wrench}
        only
        disabled={disabled}
        onClick={() => change({ technical: !p.technical })}
      />
    </div>
  )
}
import { InlineDrawings } from './drawings'
import formulas from '../core/formulaCatalog.cjs'

function FormulaPanel({ initial, close, send }) {
  const { t } = useApp(),
    [id, Id] = useState(initial || 'rpmFormula'),
    [values, V] = useState({})
  const spec = formulas[id],
    fields = {
      vc: 'vc',
      n: 'speedN',
      d: 'diameter',
      fz: 'valueZ',
      f: 'valueF',
      z: 'teeth',
      vf: 'feedFormula',
      L: 'distance',
    }
  const valid = Object.keys(spec.inputs).every(
    (k) => values[k] > 0 && (k !== 'z' || Number.isInteger(values[k])),
  )
  function submit(e) {
    e.preventDefault()
    if (!valid) return
    const question = [
      t(id),
      ...Object.entries(spec.inputs).map(([k, u]) => k + ' = ' + values[k] + ' ' + u),
    ].join(' · ')
    close()
    send(question, null, { id, values })
  }
  return (
    <Modal close={close}>
      <form className="modelList stack" onSubmit={submit}>
        <Field
          label="formulas"
          options={Object.keys(formulas)}
          value={id}
          on={(k) => {
            V({})
            Id(k)
          }}
        />
        <code>
          {spec.symbol} = {spec.expression.replaceAll('*', '×').replace('pi', 'π')} [{spec.unit}]
        </code>
        <div className="grid">
          {Object.entries(spec.inputs).map(([k, u]) => (
            <label key={k} className="field">
              {t(fields[k])} · {k} {u}
              <input
                aria-label={k}
                type="number"
                step={k === 'z' ? 1 : 'any'}
                min="0"
                placeholder={u}
                value={values[k] ?? ''}
                onChange={(e) =>
                  V({ ...values, [k]: e.target.value === '' ? undefined : e.target.valueAsNumber })
                }
              />
            </label>
          ))}
        </div>
        <small>{t('formulaHelp')}</small>
        <button className="primary" disabled={!valid}>
          {t('calcNow')}
        </button>
      </form>
    </Modal>
  )
}
function UserText({ text }) {
  return <div className="userText">{text}</div>
}
export function Answer({ turn, send, active = true, onFormula, animate = false }) {
  const {
      t,
      state: { p, machines },
    } = useApp(),
    a = turn.answer
  const name = machines.find((m) => m.id === a.machine)?.name
  const numeric = typeof a.value === 'number'
  const prefix =
    a.lead ||
    (a.field && name
      ? t('fieldResult', { machine: name, field: t(a.field) })
      : numeric
        ? a.basis === 'formulas' || !name || a.plan === 'planFormula'
          ? t('calculated')
          : t(a.details[0]?.limits ? 'rpmResult' : 'lookupResult', { machine: name })
        : '')
  const sources = [...new Map((a.sources || []).map((x) => [x.url || [x.file, x.page].join(), x])).values()]
  const short =
    numeric && name && a.answer_short?.startsWith(name)
      ? a.answer_short.slice(name.length).replace(/^ · /, '')
      : a.answer_short
  const progress = a.plan && t(a.plan)
  return (
    <article className="exchange">
      <UserText text={turn.question} />
      <div className="reply">
        <Brand />
        <div className="answer">
          {progress && <small className="plan">{progress}</small>}
          {a.warnings?.map((x) => (
            <div className={x === 'sample' ? 'demo' : 'warn'} key={x}>
              {t(x)}
            </div>
          ))}
          {a.confidence === 'low' && !a.options && a.basis !== 'none' && (
            <div className="warn">{t(a.basis === 'photo' ? 'photoCheck' : 'unverified')}</div>
          )}
          {a.parts && a.drawings ? (
            <InlineDrawings answer={a} />
          ) : (
            <>
              <p className="message">
                {prefix && prefix + ' '}
                {numeric ? <strong>{a.headline}</strong> : animate ? <Type text={a.headline} /> : a.headline}
                {numeric && '.'}
              </p>
              {short && !a.field && <p className="contextText">{short}</p>}
            </>
          )}
          {a.formulaId && onFormula && (
            <Button icon={Calculator} label={a.formulaId} onClick={() => onFormula(a.formulaId)} />
          )}
          {active && a.request && <RequestCard turn={turn} send={send} />}
          {active && a.options?.length > 0 && (
            <div className="row">
              {a.options.map((v) => (
                <button key={v} onClick={() => send(turn.question, v)}>
                  {v}
                </button>
              ))}
            </div>
          )}
          {sources.length > 0 && (
            <div className="row sources">
              {sources.map((v, i) =>
                v.url ? (
                  <button
                    className="chip"
                    key={v.url}
                    title={[v.title, v.url].join(' · ')}
                    onClick={() => {
                      if (confirm(t('openWeb') + '\n' + v.url)) device.call('openWeb', { url: v.url })
                    }}
                  >
                    <BookOpen size={15} />
                    {i + 1} · {v.file}
                  </button>
                ) : (
                  <span className="chip" key={i}>
                    <BookOpen size={15} /> {v.file === 'manual' ? t('manual') : v.file}{' '}
                    {v.page && t('page') + ' ' + v.page} {v.trust && t(v.trust)} {v.date}
                  </span>
                ),
              )}
            </div>
          )}
          {(a.trace.length > 0 || a.details?.length > 0 || (p.technical && a.metrics?.length > 0)) && (
            <details open={p.technical}>
              <summary>
                {t('readMore')}
                <ChevronDown size={16} />
              </summary>
              {a.details?.map((v, i) => (
                <div className="note" key={i}>
                  {v.formula && <strong>{v.formula}</strong>} {v.file} {v.text} {v.output}
                  {v.limits && (
                    <p>
                      {v.raw} rpm · {v.limits.join(' – ')} rpm
                    </p>
                  )}
                  {v.steps?.map((x, i) => (
                    <p key={i}>{x}</p>
                  ))}
                  {v.results?.join(' / ')}
                </div>
              ))}
              {a.trace.map((v, i) => (
                <details key={i}>
                  <summary>
                    <Check />
                    {v.name}
                  </summary>
                  <pre>{JSON.stringify(v, null, 2)}</pre>
                  {active && v.name === 'run_code' && (
                    <Button label="againRun" onClick={() => send(turn.question)} />
                  )}
                </details>
              ))}
              {p.technical &&
                a.metrics?.map((v, i) => (
                  <small key={i}>
                    {v.model} · {v.ms} ms · {v.tokens} tok
                  </small>
                ))}
            </details>
          )}
          <Rating turn={turn} />
        </div>
      </div>
    </article>
  )
}
export function Home({ historyOpen = false }) {
  const {
    t,
    state: { p, machines, materials, demos = [], hiddenMachines = [] },
    call,
    setError,
    navigate,
    state,
  } = useApp()
  const [machine, M] = useState(''),
    [choice, C] = useState(''),
    [q, Q] = useState(''),
    [busy, B] = useState(''),
    [phase, F] = useState(''),
    [events, E] = useState([]),
    [status, S] = useState(''),
    [plan, P] = useState('')
  const [photo, Y] = useState(false),
    [scan, I] = useState(),
    [formula, Formula] = useState(null)
  const [drawer, D] = useState(historyOpen),
    [turns, L] = useState([]),
    [fresh, Fresh] = useState('')
  const turn = turns.at(-1),
    thread = useRef(),
    speaking = useRef(false),
    inFlight = useRef(false)
  function select(rows) {
    if (rows) {
      I()
      L(rows)
      Fresh('')
      D(false)
      if (rows[0]?.chat) sessionStorage.setItem('thread', rows[0].chat)
    }
  }
  useEffect(() => {
    const id = sessionStorage.getItem('thread') ?? (p.startup === 'lastChat' ? state.chats[0]?.id : null)
    if (!historyOpen && p.history && id && state.chats.some((c) => c.id === id))
      call('readChat', { id }).then((rows) => {
        if (!inFlight.current) select(rows)
      })
    return () => {
      if (inFlight.current) device.call('cancel')
    }
  }, [])
  useEffect(() => {
    if (!thread.current) return
    const box = thread.current
    const last = box.lastElementChild
    if (last) box.scrollTop = last.offsetHeight > box.clientHeight ? last.offsetTop - 20 : box.scrollHeight
  }, [turn?.id, busy])
  const mic = useMic((text) => {
    if (p.reviewSpeech) {
      Q(text)
      document.querySelector('.entry textarea')?.focus()
    } else send(text)
  })
  const [voice, U] = useState(p.speak),
    voiceRef = useRef(voice)
  const compact = !!turn || !!busy
  const [target, J] = useState()
  useEffect(() => J(document.getElementById('centerbar')), [])
  const repeat = () => {
    if (turn && !speak(turn.answer.speak, p, t, turn.answer.language)) setError('noVoices')
  }
  const model = p.restricted ? p.roles.agent : choice || p.roles.agent
  function toggleVoice() {
    hush()
    voiceRef.current = !voiceRef.current
    U(voiceRef.current)
  }
  useEffect(
    () =>
      device.subscribe((e) => {
        if (!inFlight.current) return
        if (e.type === 'phase') F(e.name)
        if (e.type === 'plan') {
          P(e.key)
          if (voiceRef.current) speaking.current = speak(t(e.key), p, t)
        }
        if (e.type === 'tool_start') E((v) => [...v, e])
        if (e.type === 'tool_end') E((v) => [...v.slice(0, -1), e])
        if (e.type === 'retry') S(t(e.reason) + ' ' + e.sec + ' s')
        if (e.type === 'fallbackModel') S(t('backupModel') + ' · ' + e.model)
      }),
    [p.lang, p.speed, p.volume, p.pitch],
  )
  useEffect(() => {
    function shortcut({ detail: { action, up } }) {
      if (action === 'tap' && !busy) {
        if (p.hold) {
          up ? mic.stop() : mic.start()
        } else mic.toggle()
      }
      if (action === 'focus') document.querySelector('.entry textarea')?.focus()
      if (action === 'stop') {
        mic.stop()
        hush()
        if (busy) call('cancel')
      }
      if (action === 'repeat') repeat()
      if (action === 'history') D(true)
      if (action === 'photo') Y(true)
      if (action === 'mute') toggleVoice()
      if (action === 'technical' && !p.restricted) call('homeModel', { technical: !p.technical })
      if (action === 'picker') document.querySelector('.toolbar .picker')?.click()
      if (action === 'newChat') newChat()
      if (['fast', 'quality'].includes(action) && !p.restricted) {
        const x = p.presets[action === 'fast' ? 0 : 1]
        if (x) {
          call('homeModel', x)
          C(x.model)
        }
      }
    }
    const off = device.subscribe((e) => {
      if (e.type === 'hotkey' && !busy) mic.toggle()
    })
    window.addEventListener('action', shortcut)
    return () => {
      off()
      window.removeEventListener('action', shortcut)
    }
  })
  async function send(text, option, formula) {
    if (!text.trim() || inFlight.current) return
    inFlight.current = true
    speaking.current = false
    hush()
    B(text)
    E([])
    S('')
    P('')
    F('understand')
    Q('')
    try {
      let resolved = {}
      if (option && turn) {
        const kind = turn.answer.clarify
        resolved = {
          ...turn.resolved,
          [kind]:
            kind === 'machine'
              ? machines.find((v) => v.name === option)?.id
              : kind === 'operation'
                ? ['drilling', 'milling', 'turning'].find((k) => t(k) === option)
                : materials.find((v) => v.name === option)?.id,
        }
      }
      const r = await call('ask', {
        question: text,
        model,
        formula,
        machine: machine || (turn?.answer.machine?.startsWith('demo:') ? '' : turn?.answer.machine),
        chat: turn?.chat,
        parent: turn?.id,
        photo:
          scan && !formula && !option
            ? {
                image: scan.image,
                allowed: scan.allowed,
                model: scan.model,
                context: turns
                  .slice(turns.indexOf(scan.turn))
                  .filter((x) => x.answer.basis === 'photo')
                  .slice(-2)
                  .map((x) => [x.question.slice(0, 200), x.answer.headline.slice(0, 400)]),
              }
            : undefined,
        resolved,
      })
      if (r) {
        append(r)
        if (voiceRef.current) speak(r.answer.speak, p, t, r.answer.language, speaking.current)
      } else {
        Q(text)
        hush()
      }
    } finally {
      B('')
      inFlight.current = false
    }
  }
  function append(r) {
    L((v) => [...v, r])
    Fresh(r.id)
    if (r.chat) sessionStorage.setItem('thread', r.chat)
  }
  function newChat() {
    if (busy) return
    sessionStorage.setItem('thread', '')
    L([])
    I()
    Q('')
    C('')
    hush()
  }
  const microphone = (
    <button
      type="button"
      className={'primary orb ' + (mic.phase || '')}
      style={{ '--level': mic.level }}
      disabled={!!busy || mic.phase === 'processing'}
      aria-label={t(mic.phase || (p.hold ? 'hold' : 'tap'))}
      onPointerDown={(e) => {
        if (p.hold) {
          e.currentTarget.setPointerCapture(e.pointerId)
          mic.start()
        }
      }}
      onPointerUp={() => {
        if (p.hold) mic.stop()
      }}
      onPointerCancel={mic.stop}
      onClick={(e) => {
        if (!p.hold || !e.detail) mic.toggle()
      }}
    >
      {mic.phase ? <Square size={compact ? 20 : 38} /> : <Mic size={compact ? 24 : 48} strokeWidth={1.8} />}
    </button>
  )
  return (
    <main
      className={
        'chat ' +
        (compact ? 'hasThread ' : '') +
        (mic.phase ? 'recording ' : '') +
        (busy ? 'working ' : '') +
        (mic.reading ? 'reading' : '')
      }
    >
      {target &&
        createPortal(
          <div className="row toolbar">
            <div className="machine">
              <Factory size={19} />
              <select aria-label={t('machine')} value={machine} onChange={(e) => M(e.target.value)}>
                <option value="">
                  {t('machine')} · {t('machineAuto')}
                </option>
                {machines
                  .filter((x) => !hiddenMachines.includes(x.id))
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                      {x.sample ? ' · DEMO' : ''}
                    </option>
                  ))}
                <optgroup label={t('demoCatalog')}>
                  {demos
                    .filter((x) => !hiddenMachines.includes(x.id))
                    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name} · {x.family}
                      </option>
                    ))}
                </optgroup>
              </select>
            </div>
            <Picker
              home
              value={model}
              on={(model, remember) => {
                C(model)
                call('homeModel', { model, remember })
              }}
            />
          </div>,
          target,
        )}
      {photo && (
        <Photo
          chat={turn?.chat}
          model={model}
          question={q}
          close={() => Y(false)}
          complete={(r) => {
            I(r)
            append(r.turn)
            if (voiceRef.current) speak(r.turn.answer.speak, p, t, r.turn.answer.language)
            Q('')
            Y(false)
          }}
        />
      )}
      {drawer && (
        <Chats
          close={() => {
            D(false)
            if (historyOpen) navigate('home')
          }}
          select={(rows) => {
            select(rows)
            if (historyOpen) navigate('home')
          }}
        />
      )}
      {formula && <FormulaPanel initial={formula} close={() => Formula(null)} send={send} />}
      {compact ? (
        <section className="thread" ref={thread} aria-label={t('thread')} role="log">
          {turns.map((x) => (
            <React.Fragment key={x.id}>
              {x.id === scan?.turn.id && <Scan image={scan.image} findings={scan.findings} />}
              <Answer
                turn={x}
                send={send}
                active={!busy && turn === x}
                animate={fresh === x.id}
                onFormula={Formula}
              />
            </React.Fragment>
          ))}
          {busy && (
            <div className="exchange work">
              <UserText text={busy} />
              <div className="reply">
                <Brand />
                <div className="stack">
                  <div role="status" className="row">
                    <Loader2 className="spin" size={18} />
                    {t(plan || 'thinking')}
                  </div>
                  {status && <small>{status}</small>}
                  {p.technical && (
                    <>
                      <small>{t(phase)}</small>
                      {events.map((e, i) => (
                        <details key={i}>
                          <summary>
                            {e.name} {e.result ? <Check /> : <Loader2 className="spin" />}
                          </summary>
                          <pre>{JSON.stringify(e, null, 2)}</pre>
                        </details>
                      ))}
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      ) : (
        <div className="welcome center">
          <h1>{t('welcomeChat')}</h1>
          {microphone}
          <small>{t(p.hold ? 'holdReady' : 'voiceReady')}</small>
        </div>
      )}
      <div className="dock">
        {scan && (
          <div className="row">
            <img
              alt=""
              src={scan.image}
              style={{ width: 36, height: 36, objectFit: 'cover', borderRadius: 5 }}
            />
            <small>{t('photoActive')}</small>
            <button type="button" aria-label={t('detach')} title={t('detach')} onClick={() => I()}>
              ×
            </button>
          </div>
        )}
        <div className="live" aria-live="polite">
          {mic.phase ? (
            <>
              <AudioLines />
              {t(mic.phase)} · {t(mic.engine)} {mic.partial}
            </>
          ) : mic.reading ? (
            <>
              <AudioLines size={18} />
              {t('speaking')} <Button only label="stop" icon={Square} onClick={hush} />
            </>
          ) : null}
        </div>
        <form
          className="entry row"
          onSubmit={(e) => {
            e.preventDefault()
            send(q)
          }}
        >
          <Button
            only
            icon={ImagePlus}
            disabled={!!busy}
            label="photo"
            className="ghost"
            onClick={() => Y(true)}
          />
          <Button
            only
            icon={voice ? Volume2 : VolumeX}
            label={voice ? 'voiceOff' : 'voiceOn'}
            className="ghost mute"
            onClick={toggleVoice}
          />
          <textarea
            value={q}
            aria-label={t('type')}
            placeholder={t('chatInput')}
            rows={1}
            onChange={(e) => Q(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                send(q)
              }
            }}
          />
          {busy ? (
            <Button
              icon={Square}
              className="primary"
              label="stop"
              only
              onClick={() => {
                hush()
                call('cancel')
              }}
            />
          ) : (
            <>
              {compact && microphone}
              {(!compact || q.trim()) && (
                <button className="primary" aria-label={t('send')} disabled={!q.trim()}>
                  <Send size={20} />
                </button>
              )}
            </>
          )}
        </form>
        <div className="row bottom">
          <Button only icon={MessageSquarePlus} disabled={!!busy} label="newChat" onClick={newChat} />
          {p.history && (
            <Button label="history" icon={History} disabled={!!busy} only onClick={() => D(true)} />
          )}
          <Button
            icon={Calculator}
            label="formulas"
            disabled={!!busy}
            onClick={() => Formula('rpmFormula')}
          />
          <Button icon={FileImage} label="drawings" onClick={() => navigate('drawings')} />
          <Effort model={model} />
        </div>
        {!p.restricted && p.presets.length > 0 && (
          <div className="row presets">
            {p.presets
              .filter((x) => list(p).some((m) => m.key === x.model))
              .map((x, i) => (
                <button
                  key={i}
                  aria-pressed={x.model === model}
                  onClick={() => {
                    C(x.model)
                    call('homeModel', x)
                  }}
                >
                  {x.name}
                </button>
              ))}
          </div>
        )}
      </div>
    </main>
  )
}
