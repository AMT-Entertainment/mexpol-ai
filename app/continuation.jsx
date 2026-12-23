import React, { useState } from 'react'
import { Mic, Plus, Lock } from 'lucide-react'
import { useApp, Button, Modal, Pin } from './ui'
import { FileManager } from './knowledge'
import { Field } from './providers'
import { useMic } from './voice'
export function RequestCard({ turn, send }) {
  const { t, call, state } = useApp()
  const request = turn.answer.request
  const [action, A] = useState(''),
    [value, V] = useState(''),
    [dismissed, D] = useState(false)
  const mic = useMic((text) => V(text.replace(',', '.').match(/-?\d+(?:\.\d+)?/)?.[0] || ''))
  const m = state.machines.find((x) => x.id === request.machine)
  if (!m || dismissed) return null
  const field = request.field
  async function close() {
    A('')
    if (state.p.leave) await call('lock')
  }
  async function next() {
    D(true)
    await close()
    await send(turn.question)
  }
  async function save() {
    if (await call('fill', { id: turn.id, value: +value, status: action })) {
      if (action === 'deferred') {
        D(true)
        close()
      } else next()
    }
  }
  return (
    <div className="note stack">
      <strong>{field ? t('needField', { machine: m.name }) + ' · ' + t(field) : t('needDocument')}</strong>
      <div className="row">
        <Button
          label={field ? 'addNow' : 'addFiles'}
          icon={state.open ? Plus : Lock}
          onClick={() => A('known')}
        />
        <Button label="later" onClick={() => (field ? A('deferred') : D(true))} />
        {field && <Button label="ignore" onClick={() => A('ignored')} />}
      </div>
      {action && (
        <Modal close={close}>
          {!state.open ? (
            <Pin done={() => {}} close={close} />
          ) : field ? (
            <div className="stack">
              <h2>
                {m.name} · {t(field)} · {m.fields[field].unit}
              </h2>
              {action === 'known' && (
                <div className="row">
                  <Field
                    label="value"
                    value={value}
                    type="number"
                    on={(v) => V(Number.isFinite(v) ? String(v) : '')}
                  />
                  <Button label={mic.phase || 'tap'} icon={Mic} onClick={mic.toggle} />
                </div>
              )}
              <Button
                className="primary"
                label={action === 'known' ? 'continue' : action === 'ignored' ? 'ignore' : 'later'}
                disabled={action === 'known' && value === ''}
                onClick={save}
              />
            </div>
          ) : (
            <div className="modelList">
              <FileManager machine={m.id} after={next} />
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
