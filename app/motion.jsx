import React, { useEffect, useState } from 'react'
import { useApp } from './ui'
export function useMotion() {
  const {
    state: { p },
  } = useApp()
  return (
    p.motion !== 'off' && p.motion !== 'reduced' && !matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}
export function Type({ text }) {
  const enabled = useMotion(),
    [length, L] = useState(0)
  useEffect(() => {
    if (!enabled) return
    let id,
      start = performance.now()
    function tick(now) {
      const time = Math.max(0, now - start),
        fraction = Math.min(1, time / Math.min(420, text.length * 13))
      const next = Math.min(text.length, Math.ceil(fraction * text.length))
      L(next)
      if (next < text.length)
        id = setTimeout(
          () => tick(performance.now()),
          /[,.!?]/.test(text[next - 1]) ? 36 : 8 + Math.random() * 8,
        )
    }
    tick(start)
    return () => clearTimeout(id)
  }, [text, enabled])
  return !enabled || length >= text.length ? (
    text
  ) : (
    <span className="typing" aria-label={text}>
      {text.slice(0, length)}
      <i />
      <span aria-hidden style={{ visibility: 'hidden' }}>
        {text.slice(length)}
      </span>
    </span>
  )
}
export function Headline({ text }) {
  return (
    <h1 className="headline" aria-label={text}>
      {/^\d/.test(text)
        ? Array.from(text).map((ch, i) => (
            <span key={i} style={{ animationDelay: Math.min(7, i) * 20 + 'ms' }}>
              {ch}
            </span>
          ))
        : text}
    </h1>
  )
}
