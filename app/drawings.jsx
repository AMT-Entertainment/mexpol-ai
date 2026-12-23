import React, { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  Trash,
  ZoomIn,
  Minimize2,
  Maximize2,
  FileImage,
  Loader2,
} from 'lucide-react'
import { Button, Modal, useApp } from './ui'
import { Drop } from './transfer'
import { Field } from './providers'

function Display({ item, large = false }) {
  const ref = useRef(),
    [src, S] = useState(),
    { t } = useApp()
  useEffect(() => {
    let current = true
    const load = () =>
      device.call('renderDrawing', { id: item.id, page: item.page, large }).then((r) => {
        if (current) S(r.value || false)
      })
    if (large) {
      load()
      return () => {
        current = false
      }
    }
    const watcher = new IntersectionObserver(
      (events) => {
        if (events.some((x) => x.isIntersecting)) {
          watcher.disconnect()
          load()
        }
      },
      { root: ref.current.closest('.thread'), rootMargin: '350px' },
    )
    watcher.observe(ref.current)
    return () => {
      current = false
      watcher.disconnect()
    }
  }, [item.id, item.page, large])
  return (
    <div ref={ref} className="drawingImage">
      {src ? (
        <img alt={item.title} src={src} />
      ) : src === false ? (
        <small>{t('notFound')}</small>
      ) : (
        <Loader2 className="spin" />
      )}
    </div>
  )
}
function caption(item, t) {
  return item.title + (item.pages > 1 ? ' · ' + t('page') + ' ' + item.page + ' / ' + item.pages : '')
}
export function Viewer({ items, start, close }) {
  const [index, Index] = useState(start),
    [zoom, Zoom] = useState(false),
    { t } = useApp()
  const item = items[index]
  function move(n) {
    Zoom(false)
    Index((i) => (i + items.length + n) % items.length)
  }
  useEffect(() => {
    const keys = (e) => {
      if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault()
        move(e.key === 'ArrowRight' ? 1 : -1)
      }
    }
    window.addEventListener('keydown', keys)
    return () => window.removeEventListener('keydown', keys)
  }, [items.length])
  return (
    <Modal close={close}>
      <div className="viewer">
        <div className="viewerTitle">
          <strong>{caption(item, t)}</strong>
          <small>{item.file}</small>
        </div>
        <div key={index} className={'viewport ' + (zoom ? 'zoomed' : '')} onClick={() => Zoom(!zoom)}>
          <Display item={item} large />
        </div>
        <div className="row">
          {items.length > 1 && (
            <>
              <Button icon={ArrowLeft} label="previous" only onClick={() => move(-1)} />
              <span aria-live="polite">
                {index + 1} / {items.length}
              </span>
              <Button icon={ArrowRight} label="next" only onClick={() => move(1)} />
            </>
          )}
          <Button
            icon={zoom ? Minimize2 : ZoomIn}
            label={zoom ? 'fit' : 'zoom'}
            onClick={() => Zoom(!zoom)}
          />
        </div>
      </div>
    </Modal>
  )
}
function Preview({ item, onClick }) {
  const { t } = useApp()
  return (
    <button className="preview" onClick={onClick}>
      <Display item={item} />
      <span>
        {caption(item, t)}
        <Maximize2 size={17} />
      </span>
    </button>
  )
}
export function InlineDrawings({ answer }) {
  const { navigate } = useApp(),
    [index, Index] = useState(null)
  return (
    <div className="inlineImages">
      {answer.parts.map((p, i) =>
        p.text ? (
          <p key={i}>{p.text}</p>
        ) : answer.drawings[p.drawing] ? (
          <Preview key={i} item={answer.drawings[p.drawing]} onClick={() => Index(p.drawing)} />
        ) : null,
      )}
      {!answer.drawings.length && (
        <Button label="drawings" icon={FileImage} onClick={() => navigate('drawings')} />
      )}
      {index != null && <Viewer items={answer.drawings} start={index} close={() => Index(null)} />}
    </div>
  )
}
export function Drawings() {
  const {
      state: { machines, drawings },
      call,
      t,
      navigate,
    } = useApp(),
    [q, Q] = useState(''),
    [batch, B] = useState([]),
    [working, W] = useState(false),
    [machine, M] = useState(''),
    [index, I] = useState(null)
  const filtered = drawings.filter((f) =>
    [f.name, f.title, f.tags, ...machines.filter((m) => f.scope.includes(m.id)).map((m) => m.name)]
      .join(' ')
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  )
  const items = filtered.flatMap((f) =>
    Array.from({ length: f.pages }, (_, i) => ({ ...f, file: f.name, page: i + 1 })),
  )
  async function add() {
    W(true)
    try {
      for (const { file, title, tags } of batch) {
        if (
          !(await call('addDrawing', {
            name: file.name,
            title,
            tags,
            scope: machine ? [machine] : [],
            data: await file.arrayBuffer(),
          }))
        )
          break
        B((old) => old.filter((d) => d.file !== file))
      }
      Q('')
    } finally {
      W(false)
    }
  }
  return (
    <main className="stack library">
      <div className="spread">
        <Button label="home" icon={ArrowLeft} onClick={() => navigate('home')} />
        <h1>{t('drawings')}</h1>
        <Button label="knowledge" onClick={() => navigate('knowledge')} />
      </div>
      <small>{t('drawingHelp')}</small>
      <Drop
        multiple
        accept=".pdf,.png,.jpeg,.jpg,.webp"
        on={(files) =>
          B((old) => [
            ...old,
            ...files.map((file) => ({ file, title: file.name.replace(/\.[^.]+$/, ''), tags: '' })),
          ])
        }
      />
      {!!batch.length && (
        <div className="card stack">
          {batch.map(({ file, title, tags }, i) => {
            const edit = (v) => B((old) => old.map((x) => (x.file === file ? { ...x, ...v } : x)))
            return (
              <div className="row" key={i}>
                <Field label="drawingName" value={title} on={(title) => edit({ title })} />
                <Field label="aliases" value={tags} on={(tags) => edit({ tags })} />
                <Button
                  label="delete"
                  only
                  icon={Trash}
                  onClick={() => B(batch.filter((x) => x.file !== file))}
                />
              </div>
            )
          })}
          <div className="row">
            <Field
              label="machine"
              options={[{ id: '', name: t('global') }, ...machines]}
              value={machine}
              on={M}
            />
            <Button
              className="primary"
              icon={Plus}
              label="drawAdd"
              disabled={working || batch.some((x) => !x.title.trim())}
              onClick={add}
            />
          </div>
        </div>
      )}
      <input
        type="search"
        aria-label={t('search')}
        placeholder={t('search')}
        value={q}
        onChange={(e) => Q(e.target.value)}
      />
      {!filtered.length && <small>{t(q ? 'noResults' : 'empty')}</small>}
      <div className="grid">
        {filtered.map((f) => {
          const start = items.findIndex((x) => x.id === f.id)
          return (
            <div className="stack" key={f.id}>
              <Preview item={items[start]} onClick={() => I(start)} />
              <div className="spread">
                <small>
                  {[
                    f.scope.length
                      ? machines
                          .filter((x) => f.scope.includes(x.id))
                          .map((x) => x.name)
                          .join(', ')
                      : t('global'),
                    f.tags,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </small>
                {f.builtin ? (
                  <small>{f.source}</small>
                ) : (
                  <Button
                    label="delete"
                    icon={Trash}
                    only
                    onClick={() => {
                      if (confirm(t('confirmDelete'))) call('deleteFile', { id: f.id })
                    }}
                  />
                )}
              </div>
            </div>
          )
        })}
      </div>
      {index != null && items[index] && <Viewer items={items} start={index} close={() => I(null)} />}
    </main>
  )
}
