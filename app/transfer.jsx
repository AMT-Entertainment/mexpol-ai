import React, { useEffect, useRef, useState } from 'react'
import { FileUp, Download, Copy, Folder, Trash, Plus, History, Pin, ArrowRight, Pencil } from 'lucide-react'
import { useApp, Button, Modal } from './ui'
import { Field } from './providers'
export function Drop({ accept, multiple, on }) {
  const ref = useRef(),
    { t } = useApp()
  return (
    <button
      className="drop"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        on([...e.dataTransfer.files])
      }}
      type="button"
      onClick={() => ref.current.click()}
    >
      <FileUp />
      {t('drop')}
      <input
        hidden
        ref={ref}
        type="file"
        accept={accept}
        multiple={multiple}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          on([...e.target.files])
          e.target.value = ''
        }}
      />
    </button>
  )
}
export function Wipe() {
  const { t, call } = useApp(),
    [phrase, P] = useState('')
  return (
    <details>
      <summary className="warn">{t('wipe')}</summary>
      <Field label="wipeHelp" value={phrase} on={P} />
      <Button label="wipe" disabled={phrase !== 'DELETE MEXPOL'} onClick={() => call('erase', { phrase })} />
    </details>
  )
}
export function FolderSettings() {
  const {
    state: { folder, portable, backups, schedule, p },
    call,
    t,
    set,
  } = useApp()
  return (
    <div className="stack">
      <h3>{t('folder')}</h3>
      <small>{folder}</small>
      <Button
        label="move"
        icon={Folder}
        onClick={() => {
          if (confirm(t('move') + '?')) call('folder', { action: 'move' })
        }}
      />
      <Field
        label="portable"
        type="checkbox"
        value={portable}
        on={(portable) => {
          if (confirm(t('portableHelp'))) call('folder', { portable })
        }}
      />
      <small>{t('portableHelp')}</small>
      <details>
        <summary>{t('backups')}</summary>
        <Field
          label="backupHours"
          value={p.backupHours}
          options={[0, 1, 6, 12, 24, 168].map((id) => ({ id, name: String(id) }))}
          on={(v) => set({ backupHours: +v })}
        />
        <Button label="schedule" onClick={() => call('folder', { action: 'schedule' })} />
        {schedule && (
          <Button label="disabled" onClick={() => call('folder', { action: 'unschedule' })}>
            {schedule}
          </Button>
        )}
        <Button label="backup" onClick={() => call('backup')} />
        {backups.map((id) => (
          <Button
            label="restore"
            key={id}
            onClick={() => {
              if (confirm(t('restore') + '?')) call('restore', { id })
            }}
          >
            {new Date(+id.split('-')[0]).toLocaleString(p.lang)}
          </Button>
        ))}
      </details>
    </div>
  )
}
export function Transfer({ afterImport, startImport }) {
  const { state, t, call } = useApp()
  const [mode, M] = useState(startImport ? 'import' : 'export'),
    [preview, V] = useState(),
    [summary, S] = useState(),
    [status, R] = useState('')
  const [opt, O] = useState({
    settings: true,
    providers: true,
    machines: true,
    presets: true,
    sources: true,
    chats: false,
    includeKeys: false,
    format: 'mexpol',
    action: 'both',
    selected: [],
    actions: {},
  })
  const update = (d) => {
    O({ ...opt, ...d })
    S()
    R('')
  }
  const field = (k, type = 'checkbox', options) => (
    <Field
      key={k}
      label={k === 'format' ? 'fileType' : k === 'action' ? 'conflicts' : k}
      type={type}
      value={opt[k]}
      options={options}
      on={(v) => update({ [k]: v })}
    />
  )
  const exp = mode === 'export'
  async function load([file]) {
    if (!file) return
    const p = await call('preview', {
      data: await file.arrayBuffer(),
      json: file.name.toLowerCase().endsWith('.json'),
    })
    V(p)
    update({
      settings: !!p.profile,
      providers: !!p.providers?.length,
      machines: !!p.machines?.length,
      chats: !!p.chats?.length,
      includeKeys: false,
      actions: {},
    })
  }
  return (
    <div className="stack">
      <p>{t('transferHelp')}</p>
      <div className="row">
        {['export', 'import'].map((k) => (
          <Button
            key={k}
            label={k}
            aria-pressed={mode === k}
            onClick={() => {
              M(k)
              V()
              update({ includeKeys: false, pass: '' })
            }}
          />
        ))}
      </div>
      {exp ? (
        field(
          'format',
          'text',
          ['mexpol', 'md', 'json'].map((id) => ({ id, name: '.' + id })),
        )
      ) : (
        <Drop accept=".mexpol,.json" on={load} />
      )}
      {(exp || preview) && (
        <>
          {(!exp || opt.format === 'mexpol') && (
            <>
              <div className="grid">
                {(exp
                  ? ['settings', 'providers', 'machines', 'sources', 'chats', 'presets']
                  : ['settings', 'providers', 'machines', 'chats']
                )
                  .filter((k) => exp || (k === 'settings' ? preview.profile : preview[k]?.length))
                  .map((k) => field(k))}
              </div>
              {opt.providers && (exp || preview?.encrypted) && field('includeKeys')}
              {opt.providers && opt.includeKeys && (
                <>
                  <small>{t('keyWarning')}</small>
                  {field('pass', 'password')}
                  {!exp && field('vaultPass', 'password')}
                </>
              )}
            </>
          )}
          {exp ? (
            <>
              {(opt.chats || opt.format !== 'mexpol') && (
                <details>
                  <summary>{t('selectedChats')}</summary>
                  {state.chats.map((c) => (
                    <label key={c.id}>
                      <input
                        type="checkbox"
                        checked={opt.selected.includes(c.id)}
                        onChange={(e) =>
                          update({
                            selected: e.target.checked
                              ? [...opt.selected, c.id]
                              : opt.selected.filter((x) => x !== c.id),
                          })
                        }
                      />
                      {c.title}
                    </label>
                  ))}
                </details>
              )}
              <Button
                icon={Download}
                label="export"
                className="primary"
                onClick={async () => R(await call('export', opt))}
              />
            </>
          ) : (
            <>
              <h3>
                {t('preview')} · {preview.profile}
              </h3>
              {field('action', 'text', ['both', 'replace', 'skip'])}
              {['providers', 'machines', 'chats']
                .filter((k) => opt[k])
                .map((k) => (
                  <div key={k}>
                    <strong>
                      {t(k)} · {preview[k].length}
                    </strong>
                    {preview[k].map((x) => (
                      <div key={x.id} className="spread">
                        {x.name}
                        {x.conflict && (
                          <Field
                            label="conflicts"
                            value={opt.actions[k + ':' + x.id] || opt.action}
                            options={['both', 'replace', 'skip']}
                            on={(v) => update({ actions: { ...opt.actions, [k + ':' + x.id]: v } })}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                ))}
              <Button label="dry" onClick={async () => S(await call('import', { ...opt, dry: true }))} />
              {summary && (
                <>
                  <div className="note">
                    {Object.entries(summary).map(([k, v]) => (
                      <div key={k}>
                        {t(k)} · {v}
                      </div>
                    ))}
                  </div>
                  <Button
                    label="apply"
                    className="primary"
                    onClick={async () => {
                      if (confirm(t('apply') + '?') && (await call('import', opt))) {
                        V()
                        R('saved')
                        afterImport?.()
                      }
                    }}
                  />
                </>
              )}
            </>
          )}
        </>
      )}
      {status && <p role="status">{t(status)}</p>}
    </div>
  )
}
export function Profiles() {
  const {
      state: { profiles, p },
      t,
      call,
    } = useApp(),
    [edit, E] = useState(),
    [name, N] = useState('')
  function open(action, x) {
    N(x?.name || '')
    E({ action, id: x?.id })
  }
  return (
    <div className="stack">
      {profiles.map((x) => (
        <div className="spread card" key={x.id}>
          <strong>
            {p.id === x.id ? '✓ ' : ''}
            {x.name}
          </strong>
          <div className="row">
            {x.id !== p.id && (
              <Button
                label="switch"
                icon={ArrowRight}
                onClick={() => call('profile', { id: x.id, action: 'switch' })}
              />
            )}
            <Button label="rename" icon={Pencil} only onClick={() => open('rename', x)} />
            <Button label="duplicate" icon={Copy} only onClick={() => open('duplicate', x)} />
            {x.id !== p.id && (
              <Button
                label="delete"
                only
                icon={Trash}
                onClick={() => {
                  if (confirm(t('confirmDelete'))) call('profile', { id: x.id, action: 'delete' })
                }}
              />
            )}
          </div>
        </div>
      ))}
      <Button icon={Plus} label="newProfile" onClick={() => open('create')} />
      {edit && (
        <Modal close={() => E()}>
          <Field label="name" value={name} on={N} />
          <Button
            label="save"
            onClick={async () => {
              if (await call('profile', { ...edit, name })) E()
            }}
          />
        </Modal>
      )}
      <Transfer />
    </div>
  )
}
export function Chats({ select, close }) {
  const { state, t, call, navigate } = useApp(),
    [ids, I] = useState(),
    [q, Q] = useState(''),
    [edit, E] = useState(),
    [title, T] = useState('')
  useEffect(() => {
    let alive = true
    if (!q) {
      I()
      return
    }
    device.call('searchChats', { query: q }).then((r) => {
      if (alive) I(r.value)
    })
    return () => (alive = false)
  }, [q])
  return (
    <Modal close={close}>
      <div className="modelList stack">
        <h2>{t('history')}</h2>
        <input placeholder={t('search')} value={q} onChange={(e) => Q(e.target.value)} />
        {state.chats.length === 0 && <small>{t('empty')}</small>}
        {state.chats
          .filter((c) => !ids || ids.includes(c.id))
          .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.at - a.at)
          .map((c) => (
            <div key={c.id} className="stack card">
              <button onClick={async () => select(await call('readChat', { id: c.id }))}>
                {c.pinned && <Pin />}
                {c.title}
              </button>
              <small>{new Date(c.at).toLocaleString(state.p.lang)}</small>
              {state.open && (
                <div className="row">
                  <Button
                    label="rename"
                    icon={Pencil}
                    only
                    onClick={() => {
                      T(c.title)
                      E(c.id)
                    }}
                  />
                  <Button
                    icon={Pin}
                    only
                    label="pinChat"
                    onClick={() => call('chat', { id: c.id, action: 'pin' })}
                  />
                  <Button
                    only
                    label="delete"
                    icon={Trash}
                    onClick={() => {
                      if (confirm(t('confirmDelete'))) call('chat', { id: c.id, action: 'delete' })
                    }}
                  />
                  <Button label="export" onClick={() => call('export', { format: 'md', selected: [c.id] })} />
                </div>
              )}
              {edit === c.id && (
                <div className="row">
                  <Field label="name" value={title} on={T} />
                  <Button
                    label="save"
                    onClick={() => {
                      call('chat', { id: c.id, title })
                      E()
                    }}
                  />
                </div>
              )}
            </div>
          ))}
        {!state.open && (
          <Button
            label="unlock"
            onClick={() => {
              close()
              navigate('history')
            }}
          />
        )}
      </div>
    </Modal>
  )
}
