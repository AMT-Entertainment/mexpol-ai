import React, { useEffect, useState } from 'react'
import {
  RotateCcw,
  Keyboard,
  ChevronRight,
  Trash,
  Plus,
  Lock,
  Settings2,
  Database,
  AudioLines,
  Boxes,
  Server,
  CircleHelp,
  Shield,
  FolderSync,
  Check,
} from 'lucide-react'
import { useApp, Languages, Button, Pin, Modal } from './ui'
import { Providers, Roles, Picker, Field } from './providers'
import { Profiles, FolderSettings, Wipe } from './transfer'
import { VoiceSettings } from './voice'
import { Effort } from './home'
import { shortcuts, combo, assign, preferences, numeric, options } from '../core/shortcuts.cjs'
export function Keys() {
  const {
    state: { p, platform },
    set,
    t,
    setError,
  } = useApp()
  const [active, A] = useState(''),
    map = p.shortcuts
  const mac = platform === 'darwin'
  function save(action, key) {
    const result = assign(map, action, key)
    if (result.conflict && !confirm(t('swap') + ' ' + t(result.conflict))) return
    set({ shortcuts: assign(map, action, key, true).next })
    A('')
  }
  useEffect(() => {
    if (!active) return
    const listen = (e) => {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.key === 'Escape') {
        A('')
        return
      }
      const key = combo(e, mac)
      if (key && !e.repeat) save(active, key)
    }
    window.addEventListener('keydown', listen, true)
    return () => window.removeEventListener('keydown', listen, true)
  }, [active, map])
  return (
    <div className="card stack">
      <p>{t('shortHelp')}</p>
      {Object.keys(shortcuts).map((k) => (
        <div key={k} className="shortcut">
          <strong>{t(k)}</strong>
          <button onClick={() => A(active === k ? '' : k)}>
            {active === k ? t('record') : map[k]?.replace('Mod', mac ? '⌘' : 'Ctrl') || t('disabled')}
          </button>
          <Button only icon={Trash} label="disabled" onClick={() => save(k, '')} />
          <Button only label="resetDefault" icon={RotateCcw} onClick={() => save(k, shortcuts[k])} />
        </div>
      ))}
      <Button label="resetSection" onClick={() => set({ shortcuts, globalKey: false })} />
      <Setting k="globalKey" />
      <small>{t('globalHelp')}</small>
    </div>
  )
}
export function Setting({ k }) {
  const {
    t,
    set,
    state: { p },
  } = useApp()
  return (
    <div className="row setting">
      <Field
        label={k === 'restricted' ? 'restricted' : k}
        type={typeof preferences[k] === 'boolean' ? 'checkbox' : numeric[k] ? 'range' : 'text'}
        options={options[k]}
        min={numeric[k]?.[0]}
        max={numeric[k]?.[1]}
        value={p[k]}
        on={(v) => set({ [k]: numeric[k] ? Number(v) : v })}
      >
        {numeric[k] && p[k].toLocaleString(p.lang)}
      </Field>
      <Button label="resetDefault" only icon={RotateCcw} onClick={() => set({ [k]: preferences[k] })} />
    </div>
  )
}
const groups = {
  general: ['theme', 'size', 'motion', 'startup'],
  models: ['technical', 'retries'],
  data: ['minutes', 'leave', 'restricted', 'units'],
  privacy: ['local', 'webSearch', 'history', 'days', 'coverage', 'feedback', 'debug'],
}
export function Look() {
  return (
    <div className="stack card">
      {groups.general.map((k) => (
        <Setting key={k} k={k} />
      ))}
    </div>
  )
}
function Materials() {
  const { state, set, t } = useApp(),
    [rows, R] = useState(state.materials)
  return (
    <details>
      <summary>{t('materials')}</summary>
      <div className="stack">
        {rows.map((r, i) => (
          <div className="row" key={r.id}>
            <Field
              label="name"
              value={r.name}
              on={(name) => R(rows.map((x) => (x === r ? { ...x, name } : x)))}
            />
            <Field
              label="aliases"
              value={r.aliases.join(',')}
              on={(v) => R(rows.map((x) => (x === r ? { ...x, aliases: v.split(',') } : x)))}
            />
            <Button
              only
              label="delete"
              icon={Trash}
              onClick={() => {
                if (confirm(t('confirmDelete'))) R(rows.filter((x) => x !== r))
              }}
            />
          </div>
        ))}
        <div className="row">
          <Button
            label="add"
            onClick={() => R([...rows, { id: crypto.randomUUID(), name: '', aliases: [] }])}
          />
          <Button label="save" onClick={() => set({ materials: rows })} />
        </div>
      </div>
    </details>
  )
}
export function Presets() {
  const {
      t,
      state: { p },
      set,
    } = useApp(),
    [name, N] = useState(''),
    [model, M] = useState(p.roles.agent),
    [effort, E] = useState('low')
  return (
    <details>
      <summary>{t('quick')}</summary>
      <div className="stack">
        {p.presets.map((x, i) => (
          <div key={i} className="row">
            <strong>{x.name}</strong> {x.model.split(':').slice(1).join(':')} · {t(x.effort)}
            <Button
              label="delete"
              icon={Trash}
              only
              onClick={() => {
                if (confirm(t('confirmDelete'))) set({ presets: p.presets.filter((_, j) => i !== j) })
              }}
            />
          </div>
        ))}
        <Field label="name" value={name} on={N} />
        <Picker value={model} on={M} />
        <Field label="effort" options={['low', 'medium', 'high']} value={effort} on={E} />
        <Button
          icon={Plus}
          label="add"
          disabled={!name || !model}
          onClick={() => {
            set({ presets: [...p.presets, { name, model, effort }] })
            N('')
          }}
        />
      </div>
    </details>
  )
}
export function Diagnostics() {
  const { state, t, call } = useApp(),
    [status, S] = useState(''),
    [busy, B] = useState(false)
  async function run() {
    B(true)
    const info = await call('checkDevice'),
      lines = [t('data') + ' ✓', t('pin') + (info.pin ? ' ✓' : ' ×')]
    for (const p of state.p.providers.filter((x) => x.enabled)) {
      if (!p.consent || (state.p.local && p.hosting !== 'local')) {
        lines.push(p.name + ' · ' + t('disabled'))
        continue
      }
      const r = await device.call('manage', { action: 'refresh', id: p.id })
      lines.push(p.name + ' · ' + (r.error ? t(r.error) : '✓'))
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((x) => x.stop())
      lines.push(t('device') + ' ✓')
    } catch {
      lines.push(t('mic' + state.platform))
    }
    lines.push(
      t('voice') +
        ' · ' +
        (speechSynthesis.getVoices().some((v) => v.localService && v.lang.startsWith(state.p.lang))
          ? t('ready')
          : t('noVoices')),
    )
    S(lines.join('\n'))
    B(false)
  }
  return (
    <div className="stack">
      <Button label="check" disabled={busy} onClick={run} />
      {status && <pre>{status}</pre>}
    </div>
  )
}
export function Settings() {
  const {
      state: { p, version, platform },
      set,
      t,
      navigate,
      call,
    } = useApp(),
    [section, A] = useState('general'),
    [query, Q] = useState(''),
    [pin, P] = useState(false),
    [saved, S] = useState(false)
  useEffect(() => {
    const fn = () => {
      S(true)
      clearTimeout(fn.timer)
      fn.timer = setTimeout(() => S(false), 1300)
    }
    window.addEventListener('saved', fn)
    return () => {
      clearTimeout(fn.timer)
      window.removeEventListener('saved', fn)
    }
  }, [])
  const tabs = {
    general: Settings2,
    providers: Server,
    models: Boxes,
    voice: AudioLines,
    shortcuts: Keyboard,
    data: Database,
    profiles: FolderSync,
    privacy: Shield,
    about: CircleHelp,
  }
  const terms = {
    general: ['lang', 'update'],
    providers: ['key', 'url', 'preset', 'hosting', 'headers', 'modelId', 'probe'],
    models: ['agent', 'vision', 'extractor', 'embeddings', 'quick', 'effort', 'backupModel'],
    voice: [
      'transcriber',
      'engine',
      'speed',
      'volume',
      'pitch',
      'device',
      'reviewSpeech',
      'speak',
      'silence',
      'hold',
      'browser',
      'whisper',
      'voiceProvider',
    ],
    data: ['pin', 'knowledge', 'materials', 'change', 'drawings', 'machines', 'folder', 'manageMachines'],
    privacy: ['clearHistory'],
    about: ['diagnostics', 'logs', 'check', 'how'],
    shortcuts: [...Object.keys(shortcuts), 'globalKey'],
  }
  const keys = Object.keys(tabs).filter((k) =>
    [k, ...(groups[k] || []), ...(terms[k] || [])].some((x) =>
      [x, t(x)].some((v) => v.toLowerCase().includes(query.trim().toLowerCase())),
    ),
  )
  const current = keys.includes(section) ? section : keys[0]
  const help = {
    general: 'generalHelp',
    providers: 'providerHelp',
    models: 'modelHelp',
    voice: 'voiceHelp',
    data: 'dataHelp',
    privacy: 'historyHelp',
    about: 'aboutHelp',
  }[current]
  return (
    <main className="wide stack">
      <div className="spread">
        <Button label="home" onClick={() => navigate('home')} />
        <h1>{t('settings')}</h1>
        <span role="status">{saved ? '✓ ' + t('saved') : ''}</span>
      </div>
      <input
        type="search"
        placeholder={t('search')}
        aria-label={t('search')}
        value={query}
        onChange={(e) => Q(e.target.value)}
      />
      {!current ? (
        <p>{t('noResults')}</p>
      ) : (
        <div className="columns">
          <aside className="sidebar stack">
            {keys.map((k) => (
              <Button label={k} icon={tabs[k]} key={k} aria-pressed={current === k} onClick={() => A(k)} />
            ))}
          </aside>
          <select
            aria-label={t('settings')}
            className="narrow"
            value={current}
            onChange={(e) => A(e.target.value)}
          >
            {keys.map((k) => (
              <option key={k} value={k}>
                {t(k)}
              </option>
            ))}
          </select>
          <section className="card stack" key={current}>
            <h2>{t(current)}</h2>
            {help && <small>{t(help)}</small>}
            {current === 'general' && (
              <>
                <div className="quick">
                  {['speak', 'reviewSpeech', 'hold'].map((k) => (
                    <Field key={k} label={k} type="checkbox" value={p[k]} on={(v) => set({ [k]: v })} />
                  ))}
                </div>
                <div className="quick">
                  {['manageMachines', 'drawings', 'knowledge'].map((k) => (
                    <Button label={k} key={k} onClick={() => navigate(k)} />
                  ))}
                </div>
                <Languages />
                <Look />
                <details>
                  <summary>{t('update')}</summary>
                  {t('updateHelp')} · {version}
                </details>
              </>
            )}
            {current === 'providers' && <Providers />}
            {current === 'models' && (
              <>
                <Roles />
                <Effort model={p.roles.agent} admin />
                <Presets />
              </>
            )}
            {current === 'profiles' && <Profiles />}
            {current === 'voice' && <VoiceSettings />}
            {current === 'shortcuts' && <Keys />}
            {current === 'data' && (
              <>
                <Button label="drawings" onClick={() => navigate('drawings')} />
                <Button label="change" icon={Lock} onClick={() => P(true)} />
                <small>{t('pinLimit')}</small>
                <Materials />
                <Button label="machines" onClick={() => navigate('manageMachines')} />
                <FolderSettings />
                <Button label="knowledge" onClick={() => navigate('knowledge')} />
              </>
            )}
            {current === 'privacy' && (
              <>
                <Wipe />
                <div className="note">
                  {t('localHelp')} {t('webHelp')}
                </div>
                <Button
                  label="clearHistory"
                  onClick={() => {
                    if (confirm(t('confirmDelete'))) call('clearHistory')
                  }}
                />
              </>
            )}
            {current === 'about' && (
              <>
                <strong>
                  Mexpol AI {version} · {platform}
                </strong>
                <p>{t('notice')}</p>
                <details>
                  <summary>{t('how')}</summary>
                  <p>{t('howChat')}</p>
                </details>
                <Button
                  label="diagnostics"
                  onClick={async () => {
                    await navigator.clipboard.writeText(JSON.stringify(await call('checkDevice')))
                    S(true)
                  }}
                />
                <Button label="logs" onClick={() => call('logs')} />
                <Diagnostics />
              </>
            )}
            {current !== 'general' && groups[current]?.map((k) => <Setting k={k} key={k} />)}
            {groups[current] && (
              <Button
                label="resetSection"
                icon={RotateCcw}
                onClick={() => {
                  if (confirm(t('resetSection') + '?'))
                    set(Object.fromEntries(groups[current].map((k) => [k, preferences[k]])))
                }}
              />
            )}
          </section>
        </div>
      )}
      {pin && (
        <Modal close={() => P(false)}>
          <Pin mode="change" done={() => P(false)} />
        </Modal>
      )}
    </main>
  )
}
