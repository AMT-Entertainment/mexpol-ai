import React, { useEffect, useRef, useState } from 'react'
import { Camera, Crop, Undo2, ScanLine, Square } from 'lucide-react'
import { useApp, Button, Modal } from './ui'
import { Drop } from './transfer'
import { Notice, Field } from './providers'
import { Type } from './motion'
import { list } from '../core/models.cjs'
export function Scan({ image, findings = [], busy = false }) {
  const { t } = useApp()
  function jump(e) {
    e.currentTarget
      .closest('.center')
      ?.nextElementSibling?.querySelector('.answer')
      ?.scrollIntoView({ block: 'nearest' })
  }
  return (
    <div className="center">
      <div className={'scan ' + (busy ? 'scanning' : '')}>
        <img alt={t('photo')} src={image} />
        {busy && <div className="laser" />}
        {findings.map(
          ({ label, box }, i) =>
            box && (
              <button
                className="detect"
                key={i}
                style={{
                  left: box[0] * 100 + '%',
                  top: box[1] * 100 + '%',
                  width: box[2] * 100 + '%',
                  height: box[3] * 100 + '%',
                }}
                onClick={jump}
              >
                <span>
                  <Type text={label} />
                </span>
              </button>
            ),
        )}
      </div>
      {busy ? (
        <strong role="status">{t('scanning')}</strong>
      ) : (
        <div className="row">
          {findings.map((f, i) => (
            <button key={i} onClick={jump}>
              <Type text={f.label} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
function raster(
  src,
  sx = 0,
  sy = 0,
  w = src.videoWidth || src.width,
  h = src.videoHeight || src.height,
  region,
) {
  const c = document.createElement('canvas'),
    scale = Math.min(1, 1800 / Math.max(w, h))
  c.width = Math.round(w * scale)
  c.height = Math.round(h * scale)
  const ctx = c.getContext('2d')
  ctx.drawImage(src, sx, sy, w, h, 0, 0, c.width, c.height)
  if (region) {
    const [x, y, a, b] = region
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, y, a, b)
    ctx.clip()
    ctx.filter = 'blur(30px)'
    ctx.drawImage(src, 0, 0)
    ctx.restore()
  }
  return c.toDataURL('image/jpeg', 0.9)
}
export function Photo({ model, question, close, complete, chat }) {
  const {
    state: { p },
    call,
    t,
    navigate,
    setError,
  } = useApp()
  const [images, I] = useState([]),
    [camera, C] = useState(false),
    [busy, B] = useState(false),
    [q, Q] = useState(question),
    [rect, R] = useState([10, 10, 80, 80])
  const src = images.at(-1),
    img = useRef(),
    video = useRef(),
    origin = useRef()
  const selected = list(p).find((x) => x.key === model),
    key = selected?.vision ? model : p.roles.vision
  const models = list(p).filter((x) => [key, p.roles.visionFallback].includes(x.key))
  const targets = p.providers.filter((x) => models.some((y) => y.pid === x.id))
  const available = models.find((x) => x.key === key && x.vision)
  useEffect(() => {
    if (!camera) return
    let stream,
      alive = true
    navigator.mediaDevices
      .getUserMedia({ video: true, audio: false })
      .then((s) => {
        if (!alive) {
          s.getTracks().forEach((x) => x.stop())
          return
        }
        stream = s
        video.current.srcObject = s
      })
      .catch(() => {
        C(false)
        setError('cameraError')
      })
    return () => {
      alive = false
      stream?.getTracks().forEach((x) => x.stop())
    }
  }, [camera])
  async function choose([file]) {
    if (!file) return
    try {
      if (file.size > 32e6 || !/^image\/(png|jpeg|webp)$/.test(file.type)) throw Error()
      const bit = await createImageBitmap(file)
      I([raster(bit)])
      bit.close()
    } catch {
      setError('format')
    }
  }
  function pos(e) {
    const r = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - r.left) / r.width) * 100, ((e.clientY - r.top) / r.height) * 100].map((v) =>
      Math.max(0, Math.min(100, Math.round(v))),
    )
  }
  function region(blur) {
    const image = img.current,
      [x, y, w, h] = rect.map((v, i) =>
        Math.round((v * (i % 2 ? image.naturalHeight : image.naturalWidth)) / 100),
      )
    if (!w || !h || x + w > image.naturalWidth + 1 || y + h > image.naturalHeight + 1)
      return setError('invalid')
    I([
      ...images,
      blur
        ? raster(image, 0, 0, image.naturalWidth, image.naturalHeight, [x, y, w, h])
        : raster(image, x, y, w, h),
    ])
    R([10, 10, 80, 80])
  }
  async function send() {
    B(true)
    const result = await call('inspect', {
      model,
      chat,
      question: q,
      image: src,
      allowed: targets.map((x) => x.id),
    })
    if (result) complete({ ...result, image: src, model, allowed: targets.map((x) => x.id) })
    B(false)
  }
  return (
    <Modal
      close={() => {
        if (busy) call('cancel')
        close()
      }}
    >
      <div className="stack modelList">
        <h2>{t('photo')}</h2>
        {busy ? (
          <>
            <Scan image={src} busy />
            <Button icon={Square} label="stop" onClick={() => call('cancel')} />
          </>
        ) : !src ? (
          <>
            {camera ? (
              <>
                <video ref={video} autoPlay muted playsInline />
                <Button
                  label="capture"
                  onClick={() => {
                    if (video.current.videoWidth) {
                      I([raster(video.current)])
                      C(false)
                    }
                  }}
                />
              </>
            ) : (
              <>
                <Drop accept="image/png,image/jpeg,image/webp" on={choose} />
                <Button icon={Camera} label="camera" onClick={() => C(true)} />
              </>
            )}
          </>
        ) : (
          <>
            <small>{t('privacyPhoto')}</small>
            <div
              className="photoEdit"
              onPointerDown={(e) => {
                origin.current = pos(e)
                e.currentTarget.setPointerCapture(e.pointerId)
              }}
              onPointerUp={() => (origin.current = null)}
              onPointerMove={(e) => {
                if (!origin.current) return
                const [x, y] = origin.current,
                  [a, b] = pos(e)
                R([Math.min(a, x), Math.min(y, b), Math.abs(x - a), Math.abs(y - b)])
              }}
            >
              <img ref={img} src={src} draggable={false} alt={t('photo')} />
              <i
                style={{
                  left: rect[0] + '%',
                  top: rect[1] + '%',
                  width: rect[2] + '%',
                  height: rect[3] + '%',
                }}
              />
            </div>
            <details>
              <summary>{t('advanced')}</summary>
              {['left', 'top', 'width', 'height'].map((l, i) => (
                <Field
                  key={l}
                  label={l}
                  type="range"
                  min="0"
                  max="100"
                  value={rect[i]}
                  on={(v) => R(rect.map((x, j) => (i === j ? +v : x)))}
                />
              ))}
            </details>
            <div className="row">
              <Button label="crop" icon={Crop} onClick={() => region(false)} />
              <Button label="blur" onClick={() => region(true)} />
              <Button label="undo" icon={Undo2} onClick={() => I(images.slice(0, -1))} />
            </div>
            <Field label="question" placeholder={t('describePhoto')} value={q} on={Q} />
            {available ? (
              <>
                <strong>
                  {t('vision')} · {available.id}
                </strong>
                <small>{t('photoReuse')}</small>
                {targets.map((x) => (
                  <Notice key={x.id} p={x} />
                ))}
              </>
            ) : (
              <p>{t('needVision')}</p>
            )}
            <div className="row">
              <Button
                label="changeProvider"
                onClick={() => {
                  close()
                  navigate('settings')
                }}
              />
              <Button
                label="analyze"
                className="primary"
                icon={ScanLine}
                disabled={!available}
                onClick={send}
              />
            </div>
          </>
        )}
      </div>
    </Modal>
  )
}
