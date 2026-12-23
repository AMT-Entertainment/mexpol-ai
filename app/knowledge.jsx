import React, { useEffect, useRef, useState } from 'react'
import { Check, Trash, Plus, ChevronLeft, BookOpen, SquareArrowUp, RefreshCw } from 'lucide-react'
import { Button, Modal, useApp } from './ui'
import { Field } from './providers'
import { Consent, Editor } from './machines'
import { Drop } from './transfer'
import { Scan } from './photo'
import { Type } from './motion'
function Scope({ value, on, all = false }) {
  const {
    t,
    state: { machines },
  } = useApp()
  return (
    <Field
      label="machine"
      value={value}
      on={on}
      options={[{ id: '', name: t(all ? 'all' : 'global') }, ...machines]}
    />
  )
}
function Sheet({ machine, review, done }) {
  const { state, t, call, setError } = useApp()
  const item = state.sheets[machine || 'global']
  const [text, T] = useState(item?.text || ''),
    [count, C] = useState(0),
    [allow, A] = useState(false),
    [proposal, P] = useState(''),
    [busy, B] = useState(false),
    [saved, S] = useState(false)
  const ref = useRef()
  useEffect(() => {
    const timer = setTimeout(() => device.call('meter', { text }).then((r) => C(r.value ?? 9999)), 100)
    return () => clearTimeout(timer)
  }, [text])
  function insert(marker) {
    const el = ref.current,
      i = el.selectionStart,
      j = el.selectionEnd
    T(text.slice(0, i) + marker + text.slice(i, j) + (marker === '**' ? marker : '') + text.slice(j))
    el.focus()
  }
  return (
    <div className="card stack">
      <small>{t('sheetHelp')}</small>
      <div className="spread">
        <div className="row">
          {['# ', '- ', '**'].map((x) => (
            <button key={x} onClick={() => insert(x)}>
              {x}
            </button>
          ))}
        </div>
        <Button label="draft" disabled={busy} onClick={() => A(true)} />
      </div>
      {allow && (
        <Consent
          roles={['extractor']}
          close={() => A(false)}
          proceed={async (allowed) => {
            A(false)
            B(true)
            P(await call('draft', { machine, allowed }))
            B(false)
          }}
        />
      )}
      {proposal && (
        <div className="note">
          <strong>{t('proposal')}</strong>
          <pre>
            <Type text={proposal} />
          </pre>
          <Button
            label="accept"
            onClick={() => {
              T(proposal)
              P('')
            }}
          />
        </div>
      )}
      <textarea
        ref={ref}
        aria-label={t('sheet')}
        rows={10}
        value={text}
        onChange={(e) => {
          T(e.target.value)
          S(false)
        }}
      />
      <div className="spread">
        <strong className={count > 800 ? 'warn' : ''}>{count} / 800</strong>
        <Button
          label={saved ? 'saved' : 'save'}
          icon={Check}
          className="primary"
          disabled={count > 800}
          onClick={async () => {
            if (await call('sheet', { machine, text, review: review?.id })) {
              S(true)
              done()
            }
          }}
        />
      </div>
      <details>
        <summary>{t('preview')}</summary>
        <pre>{text}</pre>
      </details>
      <details>
        <summary>{t('versions')}</summary>
        {item?.history.map((v, i) => (
          <div key={i}>
            <pre>{v.text}</pre>
            <Button label="restore" onClick={() => T(v.text)}>
              {new Date(v.date).toLocaleString(state.p.lang)}
            </Button>
          </div>
        ))}
      </details>
    </div>
  )
}
function QForm({ initial, close, review }) {
  const { t, call, state, setError } = useApp(),
    [row, R] = useState(initial),
    [values, V] = useState(JSON.stringify(row.values || {})),
    [result, S] = useState()
  function update(k, v) {
    R({ ...row, [k]: v })
  }
  async function save() {
    let obj
    try {
      obj = JSON.parse(values)
    } catch {
      return setError('invalid')
    }
    if (await call('qa', { ...row, values: obj, review: review?.id })) close()
  }
  return (
    <div className="card stack">
      <small>{t('approveHelp')}</small>
      <Scope value={row.machine} on={(v) => update('machine', v)} />
      {['en', 'de', 'pl'].map((lang) => (
        <div className="row" key={lang}>
          <Field
            label={lang}
            value={row.questions[lang]}
            on={(v) => update('questions', { ...row.questions, [lang]: v })}
          />
          <Button
            label="testIt"
            disabled={!row.questions[lang]}
            onClick={async () =>
              S(await call('testQa', { machine: row.machine, question: row.questions[lang] }))
            }
          />
        </div>
      ))}
      {result && (
        <div className="note">
          {t(result.basis)} · {result.headline}
        </div>
      )}
      <Field label="answer" type="area" value={row.answer} on={(v) => update('answer', v)} />
      <div className="grid">
        {['material', 'approver', 'tags', 'until'].map((k) => (
          <Field
            key={k}
            label={k}
            value={row[k]}
            type={k === 'until' ? 'date' : 'text'}
            on={(v) => update(k, v)}
          />
        ))}
      </div>
      <Field label="values" value={values} on={V} />
      <div className="row">
        <Button label="cancel" onClick={close} />
        <Button label="approve" className="primary" onClick={save} />
      </div>
    </div>
  )
}
export function FileManager({ machine = '', after }) {
  const { t, state, call } = useApp()
  const [meta, M] = useState({ trust: 'unverified', scope: machine ? [machine] : [], lang: state.p.lang }),
    [files, F] = useState([]),
    [consent, C] = useState(false),
    [busy, B] = useState(false),
    [progress, P] = useState(''),
    [view, V] = useState(),
    [scan, I] = useState(),
    [query, Q] = useState('')
  function update(k, v) {
    M({ ...meta, [k]: v })
  }
  useEffect(
    () =>
      device.subscribe((e) => {
        if (e.type === 'index') P(e.name + ' · ' + e.current + ' / ' + e.total)
        if (e.type === 'scan') I(e.image)
      }),
    [],
  )
  async function add(allowed) {
    B(true)
    C(false)
    try {
      if (consent === 'reindex') await call('reindex', { id: meta.id, allowed })
      else
        for (const file of files) {
          const id = await call('addFile', {
            ...meta,
            data: await file.arrayBuffer(),
            name: file.name,
            allowed,
          })
          if (!id) return
          F((v) => v.filter((x) => x !== file))
        }
      M({ ...meta, id: undefined, name: undefined })
      after?.()
    } finally {
      B(false)
      P('')
    }
  }
  const scoped = state.files.filter(
    (f) =>
      f.kind !== 'drawing' &&
      (!machine || f.scope.includes(machine)) &&
      [f.name, f.tags, f.revision].join(' ').toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <div className="stack">
      <div className="card stack">
        <small>{t('rights')}</small>
        {meta.id && <strong>{meta.name}</strong>}
        <Drop accept=".pdf,.docx,.xlsx,.csv,.txt,.md,.png,.jpeg,.jpg,.webp" multiple on={F} />
        <small>{files.map((f) => f.name).join(' · ')}</small>
        <details open={!!meta.id}>
          <summary>{t('scope')}</summary>
          {state.machines.map((x) => (
            <label key={x.id}>
              <input
                type="checkbox"
                checked={meta.scope.includes(x.id)}
                onChange={(e) =>
                  update(
                    'scope',
                    e.target.checked ? [...meta.scope, x.id] : meta.scope.filter((id) => id !== x.id),
                  )
                }
              />
              {x.name}
            </label>
          ))}
        </details>
        <div className="grid">
          <Field
            label="trust"
            options={['official', 'internal', 'unverified']}
            value={meta.trust}
            on={(v) => update('trust', v)}
          />
          <Field
            label="langLabel"
            options={['de', 'en', 'pl']}
            value={meta.lang}
            on={(v) => update('lang', v)}
          />
          {['from', 'until', 'tags', 'revision'].map((k) => (
            <Field
              label={k}
              key={k}
              value={meta[k]}
              type={['from', 'until'].includes(k) ? 'date' : 'text'}
              on={(v) => update(k, v)}
            />
          ))}
        </div>
        {meta.id && (
          <div className="row">
            <Button
              label="save"
              onClick={async () => {
                if (await call('fileMeta', meta)) M({ ...meta, id: undefined })
              }}
            />
            <Button label="cancel" onClick={() => M({ ...meta, id: undefined })} />
            {meta.hash && <Button label="reindex" onClick={() => C('reindex')} />}
          </div>
        )}
        <Button
          className="primary"
          disabled={busy || !files.length}
          label={meta.id ? 'replace' : 'addFiles'}
          onClick={() => C('add')}
        />
        {busy && (
          <div className="row">
            {t('index')} {progress}
            <Button label="stop" onClick={() => call('cancel')} />
          </div>
        )}
        {scan && <Scan image={scan} busy />}
        {consent && <Consent roles={['vision', 'embeddings']} close={() => C(false)} proceed={add} />}
      </div>
      <input placeholder={t('search')} value={query} onChange={(e) => Q(e.target.value)} />
      <strong>{t('sourceCount', { n: scoped.length })}</strong>
      {scoped.map((x) => (
        <div className="card stack" key={x.id}>
          <strong>
            {x.name} · {x.revision}
          </strong>
          <small>
            {t(x.archived ? 'archived' : 'indexed')} · {x.count} · {t(x.trust)} · {x.tags}{' '}
            {x.until && new Date(x.until) < new Date() && t('expired')}
          </small>
          <div className="row">
            <Button label="preview" onClick={async () => V(await call('fileText', { id: x.id }))} />
            <Button
              label="edit"
              onClick={() => {
                M(x)
                window.scrollTo(0, 0)
              }}
            />
            <Button
              icon={Trash}
              label="delete"
              only
              onClick={() => {
                if (confirm(t('confirmDelete'))) call('deleteFile', { id: x.id })
              }}
            />
          </div>
        </div>
      ))}
      {view && (
        <Modal close={() => V()}>
          <div className="modelList">
            {view.map((x, i) => (
              <pre key={i}>
                {t('page')} {x.page} · {x.text}
              </pre>
            ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
export function Knowledge() {
  const { t, call, state, navigate } = useApp()
  const [tab, A] = useState(sessionStorage.getItem('fileMachine') ? 'files' : 'sheet'),
    [machine, M] = useState(
      sessionStorage.getItem('fileMachine') || sessionStorage.getItem('sheetMachine') || '',
    ),
    [query, Q] = useState(''),
    [edit, E] = useState(),
    [review, R] = useState(),
    [result, S] = useState(),
    [expired, X] = useState(false)
  useEffect(() => {
    sessionStorage.removeItem('sheetMachine')
    sessionStorage.removeItem('fileMachine')
  }, [])
  const match = (x) => JSON.stringify(x).toLowerCase().includes(query.toLowerCase())
  function change(k) {
    A(k)
    Q('')
    R()
    E()
    M('')
  }
  function done() {
    if (review) change('reviews')
    else E()
  }
  return (
    <main className="stack">
      <div className="spread">
        <Button label="home" icon={ChevronLeft} onClick={() => navigate('home')} />
        <h1>{t('knowledge')}</h1>
      </div>
      <div className="row">
        {['sheet', 'qa', 'files', 'reviews', 'coverage'].map((k) => (
          <Button label={k} key={k} aria-pressed={tab === k} onClick={() => change(k)}>
            {(k === 'reviews' && state.reviews.length) || ''}
          </Button>
        ))}
        <Button label="drawings" onClick={() => navigate('drawings')} />
      </div>
      {review && (
        <div className="note">
          {review.question} · {review.correction}
        </div>
      )}
      {['sheet', 'qa', 'files'].includes(tab) && !edit && (
        <Scope value={machine} on={M} all={tab !== 'sheet'} />
      )}
      {tab !== 'files' && !edit && (
        <input placeholder={t('search')} value={query} onChange={(e) => Q(e.target.value)} />
      )}
      {tab === 'sheet' && (
        <>
          {query &&
            Object.entries(state.sheets)
              .filter(([id, x]) => match(x.text))
              .map(([id]) => (
                <button key={id} onClick={() => M(id === 'global' ? '' : id)}>
                  {state.machines.find((m) => m.id === id)?.name || t('global')}
                </button>
              ))}
          <Sheet key={machine} machine={machine} review={review} done={done} />
        </>
      )}
      {tab === 'files' && <FileManager key={machine} machine={machine} />}
      {tab === 'qa' &&
        (edit ? (
          <QForm initial={edit} close={done} review={review} />
        ) : (
          <>
            <div className="row">
              <Button
                label="add"
                icon={Plus}
                onClick={() => E({ machine, questions: {}, answer: '', approver: '' })}
              />
              <Field type="checkbox" label="expired" value={expired} on={X} />
            </div>
            {state.qa
              .filter(
                (x) =>
                  (!machine || x.machine === machine) &&
                  match(x) &&
                  (!expired || (x.until && new Date(x.until) < new Date())),
              )
              .map((x) => (
                <div className="spread card" key={x.id}>
                  <div>
                    <strong>{x.questions[state.p.lang] || Object.values(x.questions)[0]}</strong>
                    <p>{x.answer}</p>
                    <small>
                      {x.approver} · {x.date} {x.until && new Date(x.until) < new Date() && t('expired')}
                    </small>
                  </div>
                  <div className="row">
                    <Button label="edit" onClick={() => E(x)} />
                    <Button
                      label="delete"
                      only
                      icon={Trash}
                      onClick={() => {
                        if (confirm(t('confirmDelete'))) call('removeQa', { id: x.id })
                      }}
                    />
                  </div>
                </div>
              ))}
          </>
        ))}
      {tab === 'reviews' && (
        <>
          <p>{t('reviewHelp')}</p>
          <Button label="regress" onClick={async () => S(await call('regress'))} />
          {result && (
            <strong>
              {result.count - result.failures.length} / {result.count}
            </strong>
          )}
          {!state.reviews.length && <p>{t('empty')}</p>}
          {state.reviews.filter(match).map((x) => (
            <div className="card stack" key={x.id}>
              <strong>{x.question}</strong>
              <p>
                {x.answer.headline} · {t(x.reason)}
              </p>
              <strong>{x.correction}</strong>
              <pre>{JSON.stringify(x.answer.sources, null, 2)}</pre>
              <div className="row">
                <Button
                  label="approve"
                  onClick={() => {
                    R(x)
                    A('qa')
                    E({
                      machine: x.answer.machine,
                      questions: { [x.answer.language]: x.question },
                      answer: x.correction || '',
                      approver: '',
                    })
                  }}
                />
                <Button
                  label="sheet"
                  onClick={() => {
                    R(x)
                    A('sheet')
                    M(x.answer.machine)
                  }}
                />
                {state.machines.some((m) => m.id === x.answer.machine) && (
                  <Button
                    label="fix"
                    onClick={() => {
                      R(x)
                      A('fix')
                    }}
                  />
                )}
                <Button
                  label="reject"
                  onClick={() => {
                    if (confirm(t('confirmDelete'))) call('reject', { id: x.id })
                  }}
                />
              </div>
            </div>
          ))}
        </>
      )}
      {tab === 'fix' && (
        <Editor
          initial={state.machines.find((m) => m.id === review.answer.machine)}
          review={review.id}
          after={done}
          close={done}
        />
      )}
      {tab === 'coverage' && (
        <>
          <p>{t('coverageHelp')}</p>
          {state.coverage.filter(match).map((x) => (
            <div className="spread card" key={x}>
              {x}
              <Button label="addFiles" onClick={() => change('files')} />
            </div>
          ))}
          <Button
            label="clear"
            onClick={() => {
              if (confirm(t('confirmDelete'))) call('clearCoverage')
            }}
          />
        </>
      )}
    </main>
  )
}
