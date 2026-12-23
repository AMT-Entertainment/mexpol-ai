import React, { createContext, useContext, useState, useEffect, useRef } from 'react'
import {
  Check,
  ChevronLeft,
  ArrowRight,
  Delete,
  LockKeyhole,
  ShieldCheck,
  Globe2,
  Printer,
  Download,
  SlidersHorizontal,
  MessageSquare,
  ArrowLeft,
  X,
} from 'lucide-react'
import { Providers, Roles } from './providers'
import { Effort } from './home'
import { VoiceSettings } from './voice'
import { Editor } from './machines'
import { list, roles } from '../core/models.cjs'
import { Keys, Diagnostics, Look, Presets } from './settings'
import { Transfer, FolderSettings } from './transfer'
import dict from '../bundle/i18n.json'
import { IntlMessageFormat } from 'intl-messageformat'
export const Context = createContext(null),
  useApp = () => useContext(Context)
export function translate(lang, key, args) {
  const value = dict[lang]?.[key] ?? dict.en[key] ?? dict.en.invalid
  return args ? new IntlMessageFormat(value, lang).format(args) : value
}
export function Brand() {
  return (
    <div className="brand">
      <svg viewBox="0 0 46 36" width="46" aria-hidden>
        <path fill="currentColor" d="M0 32 10 4h9l4 15L33 4h10l2 28H35l-1-14-9 14h-7l-4-14-5 14Z" />
      </svg>
      Mexpol <b>AI</b>
    </div>
  )
}
export function Button({ icon: Icon, label, only, children, ...props }) {
  const { t } = useApp()
  return (
    <button
      type="button"
      title={label ? t(label) : undefined}
      aria-label={label ? t(label) : undefined}
      {...props}
    >
      {Icon && <Icon aria-hidden />}
      {!only && label && t(label)}
      {children}
    </button>
  )
}
export function Modal({ children, close }) {
  const ref = useRef()
  useEffect(() => {
    const el = ref.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close?.()
      }}
    >
      {close && <Button only icon={X} label="close" className="exit" onClick={close} />}
      {children}
      <ErrorBox />
    </dialog>
  )
}
export function ErrorBox() {
  const { error, t, setError } = useApp()
  return error ? (
    <div role="alert" className="error" onClick={() => setError('')}>
      {t(error)}
    </div>
  ) : null
}
export function Languages() {
  const { t, state, setup, set } = useApp()
  return (
    <div className="choices">
      {Object.keys(dict)
        .sort((a, b) => ['de', 'en', 'pl'].indexOf(a) - ['de', 'en', 'pl'].indexOf(b))
        .map((id) => (
          <button
            key={id}
            lang={id}
            aria-pressed={id === state.p.lang}
            onClick={() => (state.step < 3 ? setup({ lang: id }) : set({ lang: id }))}
          >
            <span className={'flag ' + id} />
            <strong>{dict[id].native}</strong>
            <small>{t(id)}</small>
            <span className="tick">{state.p.lang === id && <Check size={17} strokeWidth={3} />}</span>
          </button>
        ))}
    </div>
  )
}
export function Intro({ icon: Icon, title, help }) {
  const { t } = useApp()
  return (
    <div className="intro">
      {Icon && (
        <span className="tile">
          <Icon size={34} />
        </span>
      )}
      <h1>{t(title)}</h1>
      {help && <p>{t(help)}</p>}
    </div>
  )
}
export function Pin({ mode = 'unlock', done, close }) {
  const { t, call, state, setError, refresh } = useApp()
  const [phrase, H] = useState(''),
    [kind, K] = useState(mode),
    [pin, P] = useState(''),
    [again, A] = useState(''),
    [current, C] = useState(''),
    [code, R] = useState(''),
    [ok, O] = useState(false),
    [active, F] = useState(0),
    [busy, B] = useState(false)
  const input = useRef(),
    second = useRef()
  const creating = kind !== 'unlock',
    wait = Math.ceil((state.wait - Date.now()) / 1000)
  useEffect(() => {
    if (wait > 0) {
      const id = setInterval(refresh, 1000)
      return () => clearInterval(id)
    }
  }, [wait > 0])
  async function send(e) {
    e.preventDefault()
    if (busy) return
    B(true)
    try {
      if (code) {
        if (ok && (await call('confirm')) !== false) await done()
        return
      }
      if (creating && pin !== again) return setError('mismatch')
      let data = await call(kind === 'create' ? 'enroll' : kind, { pin, current, code: current })
      if (data === false) {
        P('')
        A('')
        C('')
        return
      }
      if (creating) R(data)
      else await done()
    } finally {
      B(false)
    }
  }
  if (code)
    return (
      <div className="center recovery">
        <Intro icon={ShieldCheck} title="recovery" help="once" />
        <code>{code}</code>
        <div className="row">
          <Button label="save" icon={Download} onClick={() => call('saveCode', { code })} />
          <Button label="print" icon={Printer} onClick={() => window.print()} />
        </div>
        <label>
          <input type="checkbox" checked={ok} onChange={(e) => O(e.target.checked)} />
          {t('savedCode')}
        </label>
        <Button className="primary" label="next" disabled={!ok || busy} onClick={send} />
      </div>
    )
  return (
    <form className="center pin" onSubmit={send}>
      <Intro title={kind === 'recover' ? 'forgot' : kind} help="pinHelp" />
      {['change', 'recover'].includes(kind) && (
        <input
          type="password"
          placeholder={t(kind === 'recover' ? 'code' : 'current')}
          value={current}
          onChange={(e) => C(e.target.value)}
        />
      )}
      {creating && <small>{t('pinInfo')}</small>}
      <input
        ref={input}
        autoFocus
        type="password"
        placeholder={t('pin')}
        aria-label={t('pin')}
        value={pin}
        onFocus={() => F(0)}
        onChange={(e) => P(e.target.value)}
      />
      {creating && (
        <>
          <input
            ref={second}
            type="password"
            placeholder={t('again')}
            aria-label={t('again')}
            value={again}
            onFocus={() => F(1)}
            onChange={(e) => A(e.target.value)}
          />
          {/^(1234(56(78)?)?|4321|(.)(?:\4){3,})$/.test(pin) && <strong>{t('weak')}</strong>}
        </>
      )}
      <div className="keys">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 'clear', 0, 'erase'].map((k) => (
          <button
            type="button"
            key={k}
            aria-label={typeof k === 'string' ? t(k) : String(k)}
            onClick={() => {
              ;(active ? A : P)((v) => (k === 'clear' ? '' : k === 'erase' ? v.slice(0, -1) : v + k))
              ;(active ? second : input).current?.focus()
            }}
          >
            {k === 'erase' ? <Delete /> : k === 'clear' ? 'C' : k}
          </button>
        ))}
      </div>
      <div className="row">
        {close && <Button label="cancel" onClick={close} />}
        <button disabled={busy || wait > 0 || !pin} className="primary">
          {wait > 0 ? wait + ' s' : t(creating ? 'next' : 'unlock')}
        </button>
      </div>
      {!creating && (
        <Button
          className="ghost"
          label="forgot"
          onClick={() => {
            K('recover')
            P('')
          }}
        />
      )}
      {kind === 'recover' && (
        <details>
          <summary>{t('reset')}</summary>
          <input value={phrase} onChange={(e) => H(e.target.value)} />
          <Button
            label="erase"
            onClick={async () => {
              if ((await call('reset', { phrase })) !== false) location.reload()
            }}
          />
        </details>
      )}
    </form>
  )
}
function SetupKnowledge({ go }) {
  const { t, call, state } = useApp(),
    [editing, E] = useState(false)
  const sample = state.machines.some((m) => m.sample)
  return editing ? (
    <Editor close={() => E(false)} />
  ) : (
    <div className="stack">
      <Intro title="knowledge" help="knowledgeHelp" />
      <Button label="addMachine" onClick={() => E(true)} />
      <Button label="useSample" aria-pressed={sample} disabled={sample} onClick={() => call('sample')} />
      <small>{t('sample')}</small>
      <Button label="deferDocs" onClick={() => go(11)} />
    </div>
  )
}
function Summary() {
  const {
    t,
    state: { p, machines, whisper },
  } = useApp()
  return (
    <div className="stack">
      <Intro title="finish" icon={ShieldCheck} help="finishHelp" />
      <div className="card stack">
        {[
          [t('langLabel'), t(p.lang)],
          [t('providers'), p.providers.map((x) => x.name).join(' · ')],
          ...roles.map((k) => [t(k), list(p).find((x) => x.key === p.roles[k])?.id || t('none')]),
          [t('technical'), p.technical ? '✓' : t('off')],
          [t('voice'), t(p.engine) + ' · ' + (whisper ? t('ready') : t('needDownload'))],
          [t('machines'), machines.map((x) => x.name).join(', ') || t('none')],
          [t('look'), [t(p.theme), p.size + '%', t(p.motion)].join(' · ')],
          [t('profile'), p.name],
        ].map(([k, v]) => (
          <div key={k} className="spread">
            <strong>{k}</strong>
            <span>{v}</span>
          </div>
        ))}
        <Diagnostics />
      </div>
    </div>
  )
}
export function Wizard() {
  const { state, t, setup, call, refresh } = useApp(),
    { step, p } = state
  const go = (step) => (step <= 2 ? setup({ step }) : call('step', { step }))
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [step])
  const pin = step === 2 && !state.confirmed
  return (
    <>
      <header>
        <Brand />
        <div className="progress">
          <div>
            <strong>{t('setup')}</strong>
            <span>{t('step', { n: step + 1 })}</span>
          </div>
          <div className="track">
            {Array.from({ length: 13 }, (_, i) => (
              <i key={i} className={i <= step ? 'filled' : ''} />
            ))}
          </div>
        </div>
      </header>
      <main className="wizard">
        <section className={'stage s' + step} key={step}>
          {step === 2 && !pin ? (
            <Intro icon={ShieldCheck} title="savedCode" help="pinHelp" />
          ) : step === 0 ? (
            <>
              <Intro icon={Globe2} title="lang" help="langHelp" />
              <Languages />
              <small className="hint">
                <SlidersHorizontal size={17} />
                {t('laterLang')}
              </small>
            </>
          ) : step === 1 ? (
            <>
              <Intro icon={MessageSquare} title="welcome" help="literacy" />
              <div className="choices">
                {['simple', 'technical'].map((l, i) => (
                  <button
                    key={l}
                    aria-pressed={p.technical === !!i}
                    onClick={() => setup({ technical: !!i })}
                  >
                    <strong>{t(l)}</strong>
                    <small>{t(i ? 'expanded' : 'summary')}</small>
                  </button>
                ))}
              </div>
            </>
          ) : step === 3 || step === 4 ? (
            <>
              <Intro
                title={step === 3 ? 'addProvider' : 'providers'}
                help={step === 3 ? 'testingHelp' : 'moreHelp'}
              />
              <Providers />
              {step === 3 && (
                <details className="setupImport">
                  <summary>{t('setupImport')}</summary>
                  <Transfer startImport afterImport={() => go(12)} />
                </details>
              )}
            </>
          ) : step === 5 ? (
            <>
              <Intro title="models" help="modelHelp" />
              <Roles />
              <Presets />
            </>
          ) : step === 6 ? (
            <>
              <Intro title="effort" help="effortHelp" />
              <div className="card stack">
                <Effort admin model={p.roles.agent} />
                <p>
                  {t('technical')} · {t(p.technical ? 'expanded' : 'summary')}
                </p>
              </div>
            </>
          ) : step === 7 ? (
            <>
              <Intro title="voice" help="voiceHelp" />
              <VoiceSettings />
            </>
          ) : step === 8 ? (
            <>
              <Intro title="shortcuts" />
              <Keys />
            </>
          ) : step === 9 ? (
            <>
              <Intro title="transfer" />
              <div className="card stack">
                <FolderSettings />
                <Transfer afterImport={() => go(12)} />
              </div>
            </>
          ) : step === 10 ? (
            <SetupKnowledge go={go} />
          ) : step === 11 ? (
            <>
              <Intro title="look" help="lookHelp" />
              <Look />
            </>
          ) : pin ? (
            <Pin mode={state.pin ? 'change' : 'create'} done={() => go(3)} />
          ) : (
            <Summary />
          )}
          <ErrorBox />
          {pin && !state.pin && (
            <Button label="back" className="ghost" icon={ArrowLeft} onClick={() => go(1)} />
          )}
          {!pin && (
            <nav className="row">
              {step > 0 && (
                <Button icon={ArrowLeft} className="ghost" label="back" onClick={() => go(step - 1)} />
              )}
              <button className="primary" onClick={() => go(step + 1)}>
                {t(step === 12 ? 'start' : 'next')}
                <ArrowRight />
              </button>
            </nav>
          )}
        </section>
      </main>
    </>
  )
}
