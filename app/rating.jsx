import React, { useState } from 'react'
import { Copy, ThumbsUp, ThumbsDown, Mic, Volume2 } from 'lucide-react'
import { Button, Modal, useApp } from './ui'
import { Field } from './providers'
import { useMic, speak } from './voice'
function Review({ submit, close }) {
  const { t } = useApp()
  const [reason, R] = useState('wrongValue'),
    [text, T] = useState('')
  const mic = useMic(T)
  return (
    <Modal close={close}>
      <div className="stack modelList">
        <h2>{t('problem')}</h2>
        <div className="row">
          {['wrongValue', 'wrongMachine', 'misheard', 'complex', 'otherReason'].map((key) => (
            <Button label={key} key={key} aria-pressed={reason === key} onClick={() => R(key)} />
          ))}
        </div>
        <div className="row">
          <Field type="area" label="correction" value={text} on={T} />
          <Button label={mic.phase || 'tap'} icon={Mic} onClick={mic.toggle} />
        </div>
        <small>{t('ratingNotice')}</small>
        <Button label="sendProblem" className="primary" onClick={() => submit(reason, text)} />
      </div>
    </Modal>
  )
}
export function Rating({ turn }) {
  const {
      t,
      call,
      state: { p },
      setError,
    } = useApp(),
    [open, O] = useState(false),
    [status, S] = useState('')
  const a = turn.answer
  async function submit(reason, correction) {
    if (await call('rate', { id: turn.id, reason, correction })) {
      O(false)
      S('thanks')
    }
  }
  return (
    <>
      <div className="row actions">
        <Button
          icon={Volume2}
          only
          label="repeat"
          onClick={() => {
            if (!speak(a.speak, p, t, a.language)) setError('noVoices')
          }}
        />
        <Button
          icon={Copy}
          only
          label="copy"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(
                [
                  a.speak,
                  ...a.details.map((d) => d.formula || d.text),
                  ...a.sources.map((s) => s.file + ' ' + (s.page || '')),
                  t('notice'),
                ]
                  .filter(Boolean)
                  .join('\n'),
              )
              S('copied')
            } catch {
              setError('invalid')
            }
          }}
        />
        {p.feedback !== false && (
          <>
            <Button icon={ThumbsUp} only label="correct" onClick={() => submit('correct')} />
            <Button icon={ThumbsDown} only label="problem" onClick={() => O(true)} />
          </>
        )}
      </div>
      {status && <small role="status">{t(status)}</small>}
      {open && <Review close={() => O(false)} submit={submit} />}
    </>
  )
}
