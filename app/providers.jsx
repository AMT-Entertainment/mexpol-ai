import React, { useEffect, useState } from 'react'
import {
  Plus,
  RefreshCw,
  Copy,
  ArrowUp,
  Trash2,
  Power,
  Eye,
  Edit3,
  Server,
  Boxes,
  ChevronDown,
  Check,
  Star,
  Network,
} from 'lucide-react'
import { Button, Intro, Modal, useApp } from './ui'
import { roles, list, model, presets, localPresets, recommended } from '../core/models.cjs'
export function Field({ label, value, on, options, type = 'text', children, ...props }) {
  const { t } = useApp()
  const common = {
    ...props,
    'aria-label': t(label),
    value: value ?? '',
    onChange: (e) => on(type === 'number' ? e.target.valueAsNumber : e.target.value),
  }
  if (type === 'checkbox')
    return (
      <label>
        <input {...common} type="checkbox" checked={!!value} onChange={(e) => on(e.target.checked)} />
        {t(label)}
        {children}
      </label>
    )
  return (
    <label className="field">
      {t(label)}
      {options ? (
        <select {...common}>
          {options.map((k) => (
            <option key={k.id ?? k} value={k.id ?? k}>
              {k.name ?? t(k)}
            </option>
          ))}
        </select>
      ) : type === 'area' ? (
        <textarea {...common} />
      ) : (
        <input {...common} type={type} />
      )}
      {children}
    </label>
  )
}
export function Notice({ p }) {
  const { t } = useApp()
  let host = p.url
  try {
    host = new URL(p.url).host
  } catch {}
  return (
    <div className="note">
      {t('sendTo', { name: p.name, host })} {p.hosting === 'other' && t('outside')}
    </div>
  )
}
function ProviderForm({ initial, close }) {
  const { t, call, error } = useApp(),
    [p, P] = useState(
      initial || {
        preset: 'Groq',
        name: 'Groq',
        url: presets.Groq,
        hosting: 'other',
        models: ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'].map(model),
        timeout: 60,
        effortField: 'reasoning_effort',
      },
    ),
    [show, V] = useState(false),
    [busy, B] = useState(false),
    [ms, T] = useState(),
    [id, I] = useState('')
  function update(delta) {
    T()
    P({
      ...p,
      ...delta,
      ...('url' in delta
        ? {
            consent: false,
            key: '',
            headers: '',
            models: delta.preset === 'Groq' ? ['openai/gpt-oss-20b', 'openai/gpt-oss-120b'].map(model) : [],
          }
        : {}),
    })
  }
  const field = (k, type, options) => (
    <Field
      label={k}
      value={p[k]}
      type={type}
      options={options}
      on={(v) => update({ [k]: v })}
      onCopy={['key', 'headers'].includes(k) ? (e) => e.preventDefault() : undefined}
    />
  )
  async function send(test) {
    B(true)
    const models = [...p.models]
    if (id.trim() && !models.some((m) => m.id === id.trim()))
      models.push({ ...model(id.trim()), custom: true })
    const r = await call(test ? 'test' : 'provider', { ...p, models, skip: !test })
    if (r && test) {
      T(r.ms)
      P({ ...p, models: r.models })
    }
    if (r && !test) close()
    B(false)
  }
  return (
    <div className="stack card">
      <Field
        label="preset"
        value={p.preset}
        options={Object.keys(presets).map((id) => ({ id, name: id === 'custom' ? t(id) : id }))}
        on={(preset) =>
          update({
            preset,
            url: presets[preset],
            name: preset === 'custom' ? '' : preset,
            hosting: localPresets.includes(preset) ? 'local' : 'other',
          })
        }
      />
      {p.preset === 'Groq' && <small>{t('groqHelp')}</small>}
      <div className="grid">
        {field('name')}
        {field('hosting', null, ['local', 'eu', 'other'])}
      </div>
      {field('url')}
      <div className="row">
        {field('key', show ? 'text' : 'password')}
        <Button icon={Eye} only label="reveal" onClick={() => V(!show)} />
      </div>
      {localPresets.includes(p.preset) && <small>{t('optional')}</small>}
      <details>
        <summary>{t('advanced')}</summary>
        {field('headers', show ? 'text' : 'password')}
        {field('timeout', 'number')}
        <Field label="mapping" value={p.effortField} on={(v) => update({ effortField: v })} />
      </details>
      <Notice p={p} />
      {field('consent', 'checkbox')}
      <div className="row">
        <Button label={busy ? 'testing' : 'test'} disabled={!p.consent || busy} onClick={() => send(true)} />
        {ms != null && (
          <strong>
            ✓ {ms} ms · {p.models.length}
          </strong>
        )}
      </div>
      <Field label="modelId" value={id} on={I} placeholder="openai/gpt-oss-20b" />
      {ms == null && field('skipTest', 'checkbox')}
      {(error === 'fallback' || p.pass != null || error === 'passphrase') && (
        <Field type="password" label="fallback" value={p.pass} on={(pass) => P({ ...p, pass })} />
      )}
      <div className="row">
        {close && <Button label="cancel" onClick={close} />}
        <Button
          className="primary"
          icon={Check}
          label="save"
          disabled={busy || !p.name || !p.url || !p.consent || (!p.skipTest && ms == null)}
          onClick={() => send(false)}
        />
      </div>
    </div>
  )
}
export function Providers() {
  const {
      t,
      call,
      state: { p },
    } = useApp(),
    [form, F] = useState(p.providers.length ? null : true),
    [item, M] = useState(null)
  async function edit(x, duplicate) {
    const sec = await call('secret', { id: x.id })
    if (sec)
      F({
        ...x,
        ...sec,
        headers: sec.headers ? JSON.stringify(sec.headers) : '',
        id: duplicate ? undefined : x.id,
        name: x.name + (duplicate ? ' +' : ''),
      })
  }
  return (
    <div className="stack">
      {form ? (
        <ProviderForm initial={form === true ? null : form} close={() => F(null)} />
      ) : (
        <>
          {p.providers.map((x) => (
            <div key={x.id} className="card stack">
              <h2>
                {x.name} {!x.enabled && t('disabled')}
              </h2>
              <small>
                {x.url} · {t(x.hosting)}
              </small>
              <div className="row">
                {[
                  ['edit', Edit3],
                  ['duplicate', Copy],
                  ['toggle', Power],
                  ['up', ArrowUp],
                  ['refresh', RefreshCw],
                  ['delete', Trash2],
                ].map(([action, icon]) => (
                  <Button
                    key={action}
                    label={action}
                    icon={icon}
                    only
                    onClick={() => {
                      if (['duplicate', 'edit'].includes(action)) return edit(x, action === 'duplicate')
                      if (action === 'delete' && !confirm(t('confirmDelete'))) return
                      if (action === 'refresh' && !confirm(t('sendTo', { name: x.name, host: x.url }))) return
                      call('manage', { action, id: x.id })
                    }}
                  />
                ))}
              </div>
              <details>
                <summary>
                  {t('models')} · {x.models.length}
                </summary>
                {x.models.map((m) => (
                  <button key={m.id} onClick={() => M({ x, m })}>
                    {m.id}
                  </button>
                ))}
              </details>
              <Button label="modelId" icon={Plus} onClick={() => M({ x, m: { id: '', custom: true } })} />
            </div>
          ))}
          <Button icon={Plus} label="addProvider" onClick={() => F(true)} />
        </>
      )}
      {item && (
        <Modal close={() => M(null)}>
          <div className="stack">
            <Field
              label="modelId"
              disabled={item.x.models.some((m) => m.id === item.m.id) && !item.m.custom}
              value={item.m.id}
              on={(id) => M({ ...item, m: { ...model(id), custom: true } })}
            />
            {['label', 'context', 'tools', 'vision', 'json', 'effort', 'favorite'].map((k) => (
              <Field
                key={k}
                label={k === 'label' ? 'name' : k}
                type={k === 'label' ? 'text' : k === 'context' ? 'number' : 'checkbox'}
                value={item.m[k]}
                on={(v) => M({ ...item, m: { ...item.m, [k]: v } })}
              />
            ))}
            <Button
              label="probe"
              onClick={async () => {
                const r = await call('probe', { key: item.x.id + ':' + item.m.id })
                if (r) M({ ...item, m: { ...item.m, ...r } })
              }}
            />
            <Button
              label="save"
              className="primary"
              onClick={async () => {
                if (await call('manage', { action: 'model', id: item.x.id, model: item.m })) M(null)
              }}
            />
          </div>
        </Modal>
      )}
    </div>
  )
}
export function Picker({ role = 'agent', value, on, label, allowNone, home }) {
  const {
      t,
      state: { p },
    } = useApp(),
    [open, O] = useState(false),
    [query, Q] = useState(''),
    [remember, R] = useState(false)
  const all = list(p),
    selected = all.find((m) => m.key === value)
  const models = all.filter(
    (m) =>
      (role !== 'embeddings' || m.hosting === 'local') &&
      [m.label, m.id, m.provider].join(' ').toLowerCase().includes(query.toLowerCase()),
  )
  const groups = [{ id: 'favorites', name: t('favorite') }, ...p.providers]
  return (
    <>
      <button
        className="picker"
        disabled={home && p.restricted}
        onClick={() => O(true)}
        aria-label={t(label || role)}
      >
        <Boxes />
        {selected?.label || selected?.id || t(label || role)}
        <ChevronDown />
      </button>
      {open && (
        <Modal close={() => O(false)}>
          <div className="stack modelList">
            <h2>{t(label || role)}</h2>
            <input autoFocus placeholder={t('search')} value={query} onChange={(e) => Q(e.target.value)} />
            {home && <Field label="default" type="checkbox" value={remember} on={R} />}
            {allowNone && (
              <Button
                label="none"
                onClick={() => {
                  on('')
                  O(false)
                }}
              />
            )}
            {groups.map((g) => {
              const ms = models.filter((m) => (g.id === 'favorites' ? m.favorite : m.pid === g.id))
              return ms.length ? (
                <div key={g.id} className="stack">
                  <strong>{g.name}</strong>
                  {ms.map((m) => (
                    <button
                      key={m.key}
                      aria-pressed={value === m.key}
                      onClick={() => {
                        on(m.key, remember)
                        O(false)
                      }}
                    >
                      <span>{m.label || m.id}</span>
                      <small>
                        {['tools', 'vision', 'effort', 'json']
                          .filter((k) => m[k])
                          .map((tKey) => t(tKey))
                          .join(' · ')}{' '}
                        {recommended(m, role) && '★ ' + t('recommend')}
                      </small>
                    </button>
                  ))}
                </div>
              ) : null
            })}
          </div>
        </Modal>
      )}
    </>
  )
}
export function Roles() {
  const {
    state: { p },
    t,
    set,
  } = useApp()
  return (
    <div className="grid">
      {roles.map((role) => {
        const m = list(p).find((x) => x.key === p.roles[role])
        return (
          <div className="card stack" key={role}>
            <h3>{t(role)}</h3>
            <Picker
              role={role}
              value={p.roles[role]}
              allowNone={role !== 'agent'}
              on={(key) => set({ role, key })}
            />
            {m &&
              ((role === 'vision' && !m.vision) ||
                (role === 'agent' && !m.tools) ||
                (role === 'extractor' && !m.json)) && <small>⚠ {t('warningModel')}</small>}
            <Picker
              role={role}
              label="backupModel"
              allowNone
              value={p.roles[role + 'Fallback']}
              on={(key) => set({ role: role + 'Fallback', key })}
            />
          </div>
        )
      })}
    </div>
  )
}
export function Traffic() {
  const [net, N] = useState(''),
    { t } = useApp()
  useEffect(
    () =>
      device.subscribe((e) => {
        if (e.type === 'network') N(e.active && e.remote ? e.name : '')
      }),
    [],
  )
  return net ? (
    <aside className="traffic">
      <Network />
      {t('network')} · {net}
    </aside>
  ) : null
}
