import { Viewer } from './drawings'
import { Scan } from './photo'
import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  Plus,
  FileText,
  Check,
  Factory,
  Trash,
  MousePointer2,
  Mic,
  Lock,
  Download,
  Edit3,
  Settings2,
} from 'lucide-react'
import { Button, Intro, Modal, useApp } from './ui'
import { Field, Notice } from './providers'
import { Drop, Transfer } from './transfer'
import { useMotion, Type } from './motion'
import { useMic } from './voice'
import { catalog, ops } from '../core/seed.cjs'
import { list } from '../core/models.cjs'
const groups = {
  spindle: ['spindle_rpm_min', 'spindle_rpm_max', 'motor_power'],
  dimensions: ['max_tool_diameter', 'travel_x', 'travel_y', 'travel_z', 'coolant_pressure'],
}
const blank = (name) => ({
  name,
  id: crypto.randomUUID(),
  manufacturer: '',
  type: '',
  notes: [],
  aliases: [],
  rows: [],
  fields: Object.fromEntries(
    Object.entries(catalog).map(([k, unit]) => [k, { status: 'unknown', unit, value: null }]),
  ),
})
export function recipients(p, roles) {
  const ids = new Set(
    roles
      .flatMap((role) => [role, role + 'Fallback'])
      .map((k) => list(p).find((x) => x.key === p.roles[k])?.pid),
  )
  return p.providers.filter((x) => ids.has(x.id))
}
export function Consent({ roles, proceed, close, local }) {
  const {
    state: { p, step },
    t,
    navigate,
    call,
  } = useApp()
  const providers = recipients(p, roles)
  return (
    <Modal close={close}>
      <div className="modelList stack">
        <h2>{t('permission')}</h2>
        <p>{t('rights')}</p>
        {providers.map((x) => (
          <Notice key={x.id} p={x} />
        ))}
        <Button
          label="changeProvider"
          icon={Settings2}
          onClick={() => (step === 13 ? navigate('settings') : call('step', { step: 5 }))}
        />
        {local && <Button label="localExtract" onClick={local} />}
        <Button className="primary" label="next" onClick={() => proceed(providers.map((x) => x.id))} />
      </div>
    </Modal>
  )
}
function Cursor({ queue, locked, apply }) {
  const move = useMotion(),
    ref = useRef(),
    fn = useRef()
  fn.current = apply
  useEffect(() => {
    let alive = true,
      processing = false
    const delay = (ms) => new Promise((r) => setTimeout(r, move ? ms : 0))
    async function run() {
      if (processing) return
      processing = true
      while (alive && queue.current.length) {
        const event = queue.current.shift(),
          k = event.field
        if (locked.current.has(k)) continue
        const target = document.getElementById('field-' + k)
        if (target && move) {
          const r = target.getBoundingClientRect()
          const el = ref.current
          el.style.opacity = 1
          el.style.transform =
            'translate(' +
            Math.min(innerWidth - 140, r.left + r.width * 0.6) +
            'px,' +
            Math.min(innerHeight - 70, Math.max(15, r.top + 18)) +
            'px)'
          await delay(380)
          if (!alive) return
          el.animate([{ scale: 1 }, { scale: 0.92 }, { scale: 1 }], { duration: 160 })
          target.animate([{ boxShadow: '0 0 0 4px #2056e5' }, { boxShadow: '0 0 0 14px transparent' }], {
            duration: 440,
          })
        }
        if (alive && !locked.current.has(k)) fn.current(event)
        await delay(100)
      }
      if (ref.current) ref.current.style.opacity = 0
      processing = false
    }
    const id = setInterval(run, 50)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [move])
  return (
    <div ref={ref} className="cursor">
      <MousePointer2 fill="currentColor" />
      <b>Mexpol</b>
    </div>
  )
}
function Source({ source }) {
  const { call, t } = useApp(),
    [image, I] = useState()
  if (!source) return null
  if (!source.id || !/\.pdf$/i.test(source.file))
    return (
      <small>
        {source.file === 'manual' ? t('manual') : source.file} {source.page}
      </small>
    )
  return (
    <>
      <Button icon={FileText} onClick={async () => I(await call('page', source))}>
        {source.file} · {t('page')} {source.page}
      </Button>
      {image && (
        <Modal close={() => I()}>
          <img className="pdfPage" src={image} alt={source.file} />
        </Modal>
      )}
    </>
  )
}
function FieldCard({ k, f, edit, update, all }) {
  const {
      t,
      state: { p },
    } = useApp(),
    input = useRef()
  function change(text) {
    const v = String(text)
      .replace(',', '.')
      .match(/-?\d+(?:\.\d+)?/)?.[0]
    update(
      v != null
        ? { value: +v, status: 'known', confidence: 1, source: { file: 'manual' } }
        : { value: null, status: 'unknown', confidence: undefined, source: undefined },
    )
  }
  const mic = useMic(change)
  return (
    <div className={'fieldCard stack ' + (f.confidence < 0.8 ? 'uncertain' : '')} id={'field-' + k}>
      <div className="spread">
        <strong>{t(k)}</strong>
        <small>
          {t(f.status)} {f.confidence != null && Math.round(f.confidence * 100) + '%'}
        </small>
      </div>
      {edit ? (
        <div className="row">
          <input
            aria-label={t(k)}
            ref={input}
            type="number"
            step="any"
            min={0}
            value={f.value ?? ''}
            onChange={(e) => change(e.target.value)}
          />
          <b>{f.unit}</b>
          <Button label={mic.phase || 'tap'} icon={Mic} only onClick={mic.toggle} />
        </div>
      ) : (
        f.value != null && (
          <h2>
            {Number(f.value).toLocaleString(p.lang)} {f.unit}
          </h2>
        )
      )}
      {edit && f.status === 'unknown' && <small>{t('unknownHelp')}</small>}
      {edit && (
        <div className="row">
          {f.status !== 'known' && <Button label="provide" onClick={() => input.current.focus()} />}
          {['later', 'ignore'].map((l, i) => (
            <Button
              label={l}
              key={l}
              aria-pressed={f.status === (i ? 'ignored' : 'deferred')}
              onClick={() =>
                update(
                  {
                    status: i ? 'ignored' : 'deferred',
                    value: null,
                    confidence: undefined,
                    source: undefined,
                    conflicts: undefined,
                  },
                  all,
                )
              }
            />
          ))}
        </div>
      )}
      <Source source={f.source} />
      {f.conflicts?.map((x, i) => (
        <div key={i}>
          {x.value} {f.unit}
          <Source source={x.source} />
        </div>
      ))}
      {edit && f.confidence < 0.8 && (
        <Field
          type="checkbox"
          label="confirmed"
          value={f.confirmed}
          on={(confirmed) => update({ confirmed })}
        />
      )}
    </div>
  )
}
function Rows({ m, edit, update }) {
  const {
    t,
    state: { materials },
  } = useApp()
  function change(i, d) {
    update(
      m.rows.map((r, j) =>
        i === j
          ? {
              ...r,
              ...d,
              ...(Object.hasOwn(d, 'confirmed') ? {} : { source: { file: 'manual' }, confidence: 1 }),
            }
          : r,
      ),
    )
  }
  return (
    <div className="stack" id="field-rows">
      <h2>{t('rows')}</h2>
      {m.rows.map((r, i) => (
        <div className="card stack" key={i}>
          {edit ? (
            <>
              <div className="grid">
                <Field
                  label="material"
                  options={materials}
                  value={r.material}
                  on={(material) => change(i, { material })}
                />
                <Field
                  label="operation"
                  options={Object.keys(ops)}
                  value={r.operation}
                  on={(operation) => change(i, { operation })}
                />
                <Field label="vc" type="number" value={r.vc || ''} on={(vc) => change(i, { vc })} />
                <Field
                  label="units"
                  options={['m/min', 'ft/min'].map((id) => ({ id, name: id }))}
                  value={r.unit}
                  on={(unit) => change(i, { unit })}
                />
              </div>
              <Button
                label="delete"
                only
                icon={Trash}
                onClick={() => {
                  if (confirm(t('confirmDelete'))) update(m.rows.filter((_, j) => i !== j))
                }}
              />
              {r.confidence < 0.8 && (
                <Field
                  label="confirmed"
                  type="checkbox"
                  value={r.confirmed}
                  on={(confirmed) => change(i, { confirmed })}
                />
              )}
            </>
          ) : (
            <strong>
              {materials.find((x) => x.id === r.material)?.name} · {t(r.operation)} · {r.vc} {r.unit}
            </strong>
          )}
          <Source source={r.source} />
        </div>
      ))}
      {edit && (
        <Button
          icon={Plus}
          label="add"
          onClick={() =>
            update([
              ...m.rows,
              {
                material: materials[0]?.id,
                operation: 'drilling',
                vc: 0,
                unit: 'm/min',
                source: { file: 'manual' },
                confidence: 1,
              },
            ])
          }
        />
      )}
    </div>
  )
}
export function Editor({ initial, seed, close, readOnly = false, after, review }) {
  const {
    state: { machines, step, changes, files: library = [] },
    t,
    call,
    navigate,
    setError,
  } = useApp()
  const [m, M] = useState(() => initial || seed || blank('')),
    [files, D] = useState([]),
    [busy, B] = useState(false),
    [allow, C] = useState(false),
    [info, S] = useState(''),
    [all, H] = useState(false),
    [saved, A] = useState(''),
    [scan, I] = useState()
  const [missing, Missing] = useState(false),
    [attached, Attach] = useState([]),
    [storage, Storage] = useState({ drafts: [], loose: [] }),
    [peek, Peek] = useState(),
    [warn, Warn] = useState(false)
  const input = useRef()
  const linked = library.filter((f) => f.kind !== 'drawing' && !f.archived && f.scope.includes(m.id))
  const absent = Object.keys(m.fields).filter((k) => ['deferred', 'unknown'].includes(m.fields[k].status))
  const reload = () => call('listDrafts').then((x) => x && Storage(x))
  useEffect(() => {
    if (!readOnly) reload()
  }, [])
  const draft = storage.drafts.find((x) => x.machine.id === m.id)
  const queue = useRef([]),
    locked = useRef(new Set())
  const duplicate = machines.find(
    (x) => x.name.trim().toLowerCase() === m.name.trim().toLowerCase() && x.id !== m.id,
  )
  const edit = !readOnly
  const [thread, post] = useState([]),
    [message, type] = useState(''),
    [permission, permit] = useState(),
    [pending, wait] = useState(false),
    [undo, remember] = useState(),
    [agent, enable] = useState()
  const log = useRef()
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [thread, pending])
  const say = (text, more = {}) => post((old) => [...old, { text, ...more }])
  async function send(q, allowed = agent, retry = false) {
    if (!q || pending || busy) return
    if (!retry) {
      say(q, { user: true })
      type('')
    }
    wait(true)
    try {
      const answer = await call('editorChat', {
        machine: m,
        q,
        allowed,
        history: thread.slice(-4).map((x) => x.text),
      })
      if (!answer) return
      if (!answer.edits) return say(answer.text, { retry: answer.retry ? q : null })
      const fields = { ...m.fields },
        next = { ...m, fields }
      const lines = Object.entries(answer.edits)
        .map(([k, v]) => {
          if (catalog[k]) fields[k] = v
          else next[k] = v
          return t(k === 'type' ? 'typeName' : k) + ' · ' + (catalog[k] ? v.value + ' ' + v.unit : String(v))
        })
        .join('\n')
      if (answer.propose && !confirm(t('review') + '?\n' + lines)) return say(t('unchanged'))
      remember({ before: m, after: next, locks: new Set(locked.current) })
      for (const k of Object.keys(answer.edits)) locked.current.add(k)
      M(next)
      say(t('updatedDraft') + '\n' + lines)
    } finally {
      wait(false)
    }
  }
  const change = (delta) => M((x) => ({ ...x, ...delta }))
  function update(k, d, bulk = false) {
    locked.current.add(k)
    M((x) => ({
      ...x,
      fields: Object.fromEntries(
        Object.entries(x.fields).map(([key, f]) => [
          key,
          k === key || (bulk && f.status === 'unknown') ? { ...f, ...d } : f,
        ]),
      ),
    }))
  }
  function apply(e) {
    if (e.field === 'rows') change({ rows: e.data })
    else M((x) => ({ ...x, fields: { ...x.fields, [e.field]: e.data } }))
  }
  useEffect(
    () =>
      device.subscribe((e) => {
        if (e.type === 'group') S(t(e.group))
        if (e.type === 'scan') I(e.image)
        if (e.type === 'field_filled') queue.current.push(e)
        if (e.type === 'index') S(t('index') + ' · ' + e.name)
      }),
    [],
  )
  async function start(allowed, local = false) {
    C(false)
    B(true)
    try {
      queue.current = []
      Warn(false)
      Missing(false)
      const documents = await Promise.all(
        files.map(async (file) =>
          file.hash ? { hash: file.hash } : { name: file.name, data: await file.arrayBuffer() },
        ),
      )
      const result = await call('extract', { machine: m, documents, allowed, local })
      if (result) {
        queue.current = []
        const { importReport, ...out } = result
        Attach(importReport.files)
        say(
          t('updatedDraft') +
            ' · ' +
            documents.map((x, i) => x.name || files[i].name).join(', ') +
            '\n' +
            Object.entries(out.fields)
              .filter(([k, f]) => f.status === 'known' && !locked.current.has(k))
              .map(([k, f]) => t(k) + ' · ' + f.value + ' ' + f.unit)
              .join('\n'),
        )
        Warn(importReport.errors.length > 0)
        D([])
        const remaining = Object.keys(out.fields).filter(
          (k) => ['unknown', 'deferred'].includes(out.fields[k].status) && !locked.current.has(k),
        )
        M((x) => ({
          ...x,
          name: x.name || out.name,
          manufacturer: x.manufacturer || out.manufacturer,
          type: x.type || out.type,
          rows: locked.current.has('rows') ? x.rows : out.rows,
          fields: Object.fromEntries(
            Object.entries(out.fields).map(([k, f]) => [k, locked.current.has(k) ? x.fields[k] : f]),
          ),
        }))
        Missing(!!remaining.length || !out.rows.length || !!importReport.errors.length)
        await reload()
      }
    } finally {
      B(false)
      S('')
    }
  }
  async function save(merge = false) {
    if (Object.values(m.fields).some((f) => f.status === 'unknown')) {
      Missing(true)
      return
    }
    if (!confirm(t('review') + '?')) return
    let machine = m
    if (merge && duplicate)
      machine = {
        ...duplicate,
        ...m,
        fields: {
          ...duplicate.fields,
          ...Object.fromEntries(
            Object.entries(m.fields).filter(
              ([k, f]) => f.status === 'known' || duplicate.fields[k].status !== 'known',
            ),
          ),
        },
        rows: [
          ...duplicate.rows.filter(
            (r) => !m.rows.some((x) => x.material === r.material && x.operation === r.operation),
          ),
          ...m.rows,
        ],
      }
    const id = await call('commitMachine', {
      machine,
      manual: !files.length,
      merge,
      overwrite: !!initial,
      review,
    })
    if (id) {
      A(id)
      after?.(id)
    }
  }
  function defer() {
    M((x) => ({
      ...x,
      fields: Object.fromEntries(
        Object.entries(x.fields).map(([k, f]) => [
          k,
          f.status === 'unknown' ? { ...f, status: 'deferred' } : f,
        ]),
      ),
    }))
    Missing(false)
  }
  function pick() {
    input.current.click()
  }
  function resume(d) {
    locked.current.clear()
    post([])
    enable()
    M(d.machine)
    Attach(d.files)
    D([])
  }
  function choose(next, immediate = false) {
    if (!next.length) return
    Missing(false)
    const combined = [...new Set([...files, ...next])]
    if (combined.length > 20) return setError(t('batchLimit'))
    D(combined)
    if (immediate) C(true)
  }
  const importActions = (
    <>
      <small>{t('localHint')}</small>
      <div className="row">
        <Button
          className="primary"
          label="extract"
          disabled={!files.length || busy}
          onClick={() => C(true)}
        />
        <Button label="localExtract" disabled={!files.length || busy} onClick={() => start([], true)} />
      </div>
    </>
  )
  if (saved)
    return (
      <div className="center card">
        <Intro title="machineSaved" icon={Check} />
        {step === 13 && (
          <>
            <Button
              label="draft"
              onClick={() => {
                sessionStorage.setItem('sheetMachine', saved)
                navigate('knowledge')
              }}
            />
            <Button
              label="addFiles"
              onClick={() => {
                sessionStorage.setItem('fileMachine', saved)
                navigate('knowledge')
              }}
            />
          </>
        )}
        <Button label="back" onClick={close} />
      </div>
    )
  return (
    <div className="stack">
      <div className="spread">
        <Button
          label="back"
          icon={ArrowLeft}
          onClick={() => {
            if (busy) call('cancel')
            close()
          }}
        />
        <h1>{readOnly ? m.name : initial ? t('edit') : t('addMachine')}</h1>
      </div>
      {m.sample && <strong className="warn">{t('sample')}</strong>}
      <input
        type="file"
        ref={input}
        hidden
        multiple
        accept=".pdf"
        onChange={(e) => {
          choose([...e.target.files], true)
          e.target.value = ''
        }}
      />
      {edit &&
        !busy &&
        storage.drafts
          .filter((d) =>
            !initial && !seed && !attached.length
              ? !machines.some((x) => x.id === d.machine.id)
              : d === draft && !attached.length,
          )
          .map((d) => (
            <div className="spread note" key={d.machine.id}>
              <Button icon={FileText} label="resumePDF" onClick={() => resume(d)}>
                {' '}
                · {d.machine.name || d.files[0]?.name}
              </Button>
              <Button
                label="delete"
                only
                icon={Trash}
                onClick={async () => {
                  if (confirm(t('confirmDelete'))) {
                    await call('discard', { id: d.machine.id })
                    reload()
                  }
                }}
              />
            </div>
          ))}
      <div className={edit ? 'machineWorkspace' : 'stack'}>
        {edit && (
          <div className="machineThread stack">
            <div className="threadLog" role="log" ref={log}>
              <strong>Mexpol AI</strong>
              <p>{t('editorWelcome')}</p>
              {thread.map((item, i) => (
                <div className={item.user ? 'editUser' : 'editReply'} key={i}>
                  <p>{item.text}</p>
                  {item.retry && i === thread.length - 1 && !agent && (
                    <Button label="useEditorAI" onClick={() => permit(item.retry)} />
                  )}
                </div>
              ))}
              {pending && <p>…</p>}
              {undo?.after === m && (
                <Button
                  label="undo"
                  disabled={busy || pending}
                  onClick={() => {
                    M(undo.before)
                    locked.current = undo.locks
                    remember()
                    say(t('undo'))
                  }}
                />
              )}
            </div>
            {permission && (
              <Consent
                roles={['agent']}
                close={() => permit()}
                proceed={(ids) => {
                  permit()
                  enable(ids)
                  if (typeof permission === 'string') send(permission, ids, true)
                }}
              />
            )}
            {!m.sample && (
              <div className="stack fileTray">
                {Array.from(new Map([...linked, ...attached].map((x) => [x.id, x])).values()).map((f) => (
                  <div className="row" key={f.id}>
                    <Source source={{ id: f.id, file: f.name, page: 1 }} />
                    {!f.count && <small className="warn">{t('noText')}</small>}
                  </div>
                ))}
              </div>
            )}
            {edit && !busy && !m.sample && storage.loose.length > 0 && (
              <details>
                <summary>{t('recoverPDF')}</summary>
                {storage.loose.map((f) => (
                  <div key={f.hash} className="spread">
                    <Button
                      icon={FileText}
                      onClick={async () => Peek(await call('previewLoose', { hash: f.hash }))}
                    >
                      {f.name} · {f.size} KB
                    </Button>
                    <Button
                      label="attach"
                      icon={Plus}
                      onClick={() => choose([...files.filter((d) => d.hash !== f.hash), f])}
                    />
                  </div>
                ))}
              </details>
            )}
            {peek && (
              <Modal close={() => Peek()}>
                <img className="pdfPage" src={peek} alt="PDF" />
              </Modal>
            )}
            {!m.sample && !busy && !pending && (
              <>
                {files.length > 0 && (
                  <div className="stack fileTray">
                    {files.map((f, i) => (
                      <button key={i} onClick={() => D(files.filter((x) => x !== f))}>
                        {f.name} ×
                      </button>
                    ))}
                    {importActions}
                  </div>
                )}
                <Drop accept=".pdf,.docx,.xlsx,.txt,.csv,.md,.png,.jpeg,.jpg,.webp" multiple on={choose} />
              </>
            )}
            <div className="editComposer">
              <textarea
                rows={2}
                placeholder={t('editorHint')}
                value={message}
                maxLength={4000}
                onChange={(e) => type(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault()
                    send(message.trim())
                  }
                }}
              />
              <div className="spread">
                <Button
                  label={agent ? 'localChat' : 'useEditorAI'}
                  disabled={pending || busy}
                  onClick={() => (agent ? enable() : permit(true))}
                />
                <Button
                  className="primary"
                  label="send"
                  disabled={pending || busy || !message.trim()}
                  onClick={() => send(message.trim())}
                />
              </div>
            </div>
            {!m.sample && <small>{t('attachHelp')}</small>}
          </div>
        )}
        <aside className="stack machineSide" inert={pending || undefined}>
          {edit && (
            <div className="spread sideTop">
              <strong>
                {t('machine')} · {Object.values(m.fields).filter((f) => f.status === 'known').length}/
                {Object.keys(catalog).length}
              </strong>
              {!duplicate && (
                <Button
                  label="save"
                  className="primary"
                  disabled={busy || !!files.length || !m.name.trim()}
                  onClick={() => save()}
                />
              )}
            </div>
          )}
          {warn && <small className="warn">{t('importWarn')}</small>}
          {missing && (
            <Modal close={() => Missing(false)}>
              <div className="stack">
                <h2>{t('incomplete')}</h2>
                <p>{t('missingHelp')}</p>
                {warn && <small className="warn">{t('importWarn')}</small>}
                <ul>
                  {absent.map((k) => (
                    <li key={k}>{t(k)}</li>
                  ))}
                  {!m.rows.length && <li>{t('rows')}</li>}
                </ul>
                {!m.sample && <Button label="addPDF" className="primary" icon={Plus} onClick={pick} />}
                <Button label="reviewFields" onClick={() => Missing(false)} />
                <Button label="laterAll" onClick={defer} />
              </div>
            </Modal>
          )}
          {allow && (
            <Consent
              roles={['extractor', 'vision', 'embeddings']}
              close={() => C(false)}
              local={() => start([], true)}
              proceed={start}
            />
          )}
          <>
            {busy && (
              <div className="spread note sticky">
                <Type text={info} />
                <Button label="stop" onClick={() => call('cancel')} />
              </div>
            )}
            {scan && <Scan image={scan} busy />}
            {edit ? (
              <>
                <div className="grid">
                  {['name', 'manufacturer', 'type', 'aliases', 'notes'].map((k) => (
                    <Field
                      key={k}
                      label={k === 'type' ? 'typeName' : k}
                      value={Array.isArray(m[k]) ? m[k].join(',') : m[k]}
                      on={(v) => change({ [k]: Array.isArray(m[k]) ? v.split(',') : v })}
                    />
                  ))}
                </div>
                {absent.length > 0 && <Button label="laterAll" onClick={defer} />}
                <Field label="allUnknown" type="checkbox" value={all} on={H} />
              </>
            ) : (
              <p>
                {m.manufacturer} · {m.type} {m.notes.join(' ')}
              </p>
            )}
            {Object.entries(groups).map(([k, fields]) => (
              <section className="stack" key={k}>
                <h2>{t(k)}</h2>
                <div className="grid fields">
                  {fields.map((field) => (
                    <FieldCard
                      key={field}
                      k={field}
                      edit={edit}
                      f={m.fields[field]}
                      all={all}
                      update={(d, bulk) => update(field, d, bulk)}
                    />
                  ))}
                </div>
              </section>
            ))}
            <Rows
              m={m}
              edit={edit}
              update={(rows) => {
                locked.current.add('rows')
                change({ rows })
              }}
            />
            {edit && duplicate && (
              <div className="card stack">
                <h3>{t('exists')}</h3>
                {Object.keys(catalog).map((k) => (
                  <div key={k} className="spread">
                    {t(k)}
                    <span>
                      {duplicate.fields[k].value ?? t(duplicate.fields[k].status)} →{' '}
                      {m.fields[k].value ?? t(m.fields[k].status)}
                    </span>
                  </div>
                ))}
                {duplicate.sample && <p>{t('createReal')}</p>}
                <Button
                  label="merge"
                  disabled={busy || !!files.length || duplicate.sample}
                  onClick={() => save(true)}
                />
                <Button
                  label="newVersion"
                  onClick={() => change({ name: m.name + ' · ' + (machines.length + 1) })}
                />
              </div>
            )}
            {changes && (
              <details>
                <summary>{t('changes')}</summary>
                {changes
                  .filter((x) => x.machine === m.id)
                  .map((v, i) => (
                    <p key={i}>
                      {new Date(v.at).toLocaleString()} · {t('admin')} · {t(v.field)} · {v.old?.value ?? '—'}{' '}
                      → {v.next.value ?? t(v.next.status)}
                    </p>
                  ))}
              </details>
            )}
            {busy && <Cursor queue={queue} locked={locked} apply={apply} />}
          </>
        </aside>
      </div>
    </div>
  )
}
export function Machines({ admin = false }) {
  const {
      state: { machines, demos = [], drawings = [], hiddenMachines = [] },
      call,
      t,
      navigate,
    } = useApp(),
    [q, Q] = useState(''),
    [selected, S] = useState(),
    [demo, view] = useState(),
    [images, display] = useState(),
    [show, F] = useState(false)
  const [notice, notify] = useState('')
  const [ext, setExt] = useState('mexpolmachine'),
    [batch, setBatch] = useState(null)
  const controls = (x) => (
    <div className="row visibility">
      <label>
        <input
          type="checkbox"
          role="switch"
          checked={!hiddenMachines.includes(x.id)}
          onChange={(e) => call('visibility', { id: x.id, visible: e.target.checked })}
        />
        {t('inPicker')}
      </label>
      <Button
        label="exportMachine"
        icon={Download}
        only
        onClick={async () => {
          if ((await call('exportMachine', { id: x.id, ext })) === 'saved')
            notify(t('saved') + ' · ' + x.name)
        }}
      />
    </div>
  )
  const sets = demo ? drawings.filter((f) => f.builtin && f.tags.split(', ').includes(demo.name)) : []
  function copyDemo() {
    const m = blank(demo.name)
    m.type = demo.family
    m.notes = [t('catalogNote'), demo.url, ...demo.specs.map((f) => f.label + ' ' + f.value + ' ' + f.unit)]
    for (const f of demo.specs)
      if (f.key && typeof f.value === 'number')
        Object.assign(m.fields[f.key], {
          value: f.value,
          status: 'known',
          confidence: 0.7,
          source: { file: 'Mexpol · ' + demo.name },
        })
    view()
    S({ seed: m })
  }
  return (
    <main className="stack">
      {selected ? (
        <Editor
          seed={selected.seed}
          initial={selected === true || selected.seed ? undefined : selected}
          readOnly={!admin}
          close={() => S()}
        />
      ) : (
        <>
          <div className="spread">
            <Button label="home" onClick={() => navigate('home')} />
            <h1>{t('machines')}</h1>
            <Button
              label={admin ? 'addMachine' : 'admin'}
              icon={admin ? Plus : Lock}
              onClick={() => (admin ? S(true) : navigate('manageMachines'))}
            />
          </div>
          {admin && (
            <div className="row">
              <Button
                label="importMachine"
                icon={FileText}
                onClick={async () => {
                  const name = await call('importMachine')
                  if (name && name !== 'cancelled') {
                    Q('')
                    notify(t('machineSaved') + ' · ' + name)
                  }
                }}
              />
              <Button label="exportMany" icon={Download} onClick={() => setBatch(demos.map((x) => x.id))} />
              <select aria-label={t('fileType')} value={ext} onChange={(e) => setExt(e.target.value)}>
                <option value="mexpolmachine">.mexpolmachine</option>
                <option value="mm">.mm</option>
              </select>
              <small>{t('machineFormat')}</small>
              {batch && (
                <Modal close={() => setBatch(null)}>
                  <div className="stack">
                    <h2>
                      {t('exportMany')} · {batch.length}
                    </h2>
                    <div className="row">
                      <Button label="demoCatalog" onClick={() => setBatch(demos.map((x) => x.id))} />
                      <Button
                        label="selectMachines"
                        onClick={() => setBatch([...machines, ...demos].map((x) => x.id))}
                      />
                      <Button label="clearSelection" onClick={() => setBatch([])} />
                    </div>
                    <div style={{ maxHeight: '45vh', overflowY: 'auto' }}>
                      {[...machines, ...demos].map((x) => (
                        <label key={x.id} className="row">
                          <input
                            type="checkbox"
                            checked={batch.includes(x.id)}
                            onChange={(e) =>
                              setBatch(
                                e.target.checked ? [...batch, x.id] : batch.filter((id) => id !== x.id),
                              )
                            }
                          />
                          {x.name} <small>{x.family || x.type}</small>
                        </label>
                      ))}
                    </div>
                    <Button
                      className="primary"
                      label="export"
                      disabled={!batch.length}
                      onClick={async () => {
                        if ((await call('exportMachine', { ids: batch, ext })) === 'saved') {
                          notify(t('saved') + ' · ' + batch.length)
                          setBatch(null)
                        }
                      }}
                    >
                      {' '}
                      .{ext}
                    </Button>
                  </div>
                </Modal>
              )}
            </div>
          )}
          {notice && <div role="status">{notice}</div>}
          <input placeholder={t('search')} value={q} onChange={(e) => Q(e.target.value)} />

          <div className="grid">
            {machines
              .filter((x) =>
                [x.name, x.manufacturer, ...x.aliases].join(' ').toLowerCase().includes(q.toLowerCase()),
              )
              .map((x) => {
                const count = Math.round(
                  (100 * Object.values(x.fields).filter((f) => f.status === 'known').length) /
                    Object.keys(x.fields).length,
                )
                return (
                  <div className="stack card" key={x.id}>
                    <button className="spread" onClick={() => S(x)}>
                      <Factory />
                      <h2>{x.name}</h2>
                      <span className="ring" style={{ '--value': count + '%' }}>
                        {count}%
                      </span>
                    </button>
                    {admin && controls(x)}
                    {x.sample && <small>{t('sample')}</small>}
                    {admin && (
                      <div className="row">
                        <Button label="edit" icon={Edit3} onClick={() => S(x)} />
                        <Button
                          label="delete"
                          only
                          icon={Trash}
                          onClick={() => {
                            if (confirm(t('deleteMachine'))) call('deleteMachine', { id: x.id })
                          }}
                        />
                      </div>
                    )}
                  </div>
                )
              })}
          </div>
          <h2>
            {t('demoCatalog')} · {demos.length}
          </h2>
          <small>{t('demoHint')}</small>
          <div className="grid demoGrid">
            {demos
              .filter((x) =>
                (x.name + x.family)
                  .replace(/\W/g, '')
                  .toLowerCase()
                  .includes(q.replace(/\W/g, '').toLowerCase()),
              )
              .map((x) => (
                <div key={x.id} className="demoItem">
                  <button onClick={() => view(x)}>
                    <strong>{x.name}</strong>
                    <small>{x.family}</small>
                  </button>
                  {admin && controls(x)}
                </div>
              ))}
          </div>
          {demo && (
            <Modal close={() => view()}>
              <div className="stack demoDetails">
                <h2>{demo.name}</h2>
                <strong>{demo.family}</strong>
                {demo.specs.map((f) => (
                  <div key={f.attr} className="spread">
                    <span>{f.label}</span>
                    <b>
                      {f.value} {f.unit}
                    </b>
                  </div>
                ))}
                {!demo.specs.length && <p>{t('noTable')}</p>}
                <small>{demo.url}</small>
                <small>{t('catalogNote')}</small>
                {sets.length > 0 && (
                  <>
                    <h3>{t('drawings')}</h3>
                    {sets.map((f) => (
                      <Button
                        key={f.id}
                        onClick={() =>
                          display(
                            Array.from({ length: f.pages }, (_, i) => ({ ...f, page: i + 1, file: f.name })),
                          )
                        }
                      >
                        {f.title} · {f.pages}
                      </Button>
                    ))}
                    <small>{t('variantHint')}</small>
                  </>
                )}
                {admin && <Button className="primary" label="copyDemo" onClick={copyDemo} />}
              </div>
            </Modal>
          )}
          {images && <Viewer items={images} start={0} close={() => display()} />}
          {admin && (
            <>
              <Button label="import" onClick={() => F(true)} />
              {show && <Transfer />}
            </>
          )}
        </>
      )}
    </main>
  )
}
