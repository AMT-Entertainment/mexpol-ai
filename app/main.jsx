import React, { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Menu, Settings2, Lock, LockOpen, ShieldCheck, Mic } from 'lucide-react'
import '@fontsource-variable/inter'
import './style.css'
import './flat.css'
import { Drawings } from './drawings'
import { Knowledge } from './knowledge'
import { Machines } from './machines'
import { Settings } from './settings'
import { combo } from '../core/shortcuts.cjs'
import { VoiceSettings } from './voice'
import { Home } from './home'
import { Providers, Roles, Traffic, Picker, Field } from './providers'
import { Context, useApp, translate, Brand, Button, Modal, ErrorBox, Pin, Wizard } from './ui'
function VaultGate() {
  const { call, t, state } = useApp(),
    [pass, P] = useState(''),
    [skip, K] = useState(false)
  if (!state.fallback || !state.open || skip) return null
  return (
    <Modal close={() => K(true)}>
      <div className="stack">
        <Field type="password" label="fallback" value={pass} on={P} />
        <Button label="unlock" onClick={() => call('vault', { pass })} />
      </div>
    </Modal>
  )
}
function Shell() {
  const { state, t, call, page, navigate } = useApp()
  const [menu, M] = useState(false)
  useEffect(() => {
    function handle(ev) {
      if (document.querySelector('dialog[open]')) return
      if (ev.type === 'keydown' && ev.repeat) return
      const chord = combo(ev, state.platform === 'darwin')
      const action = Object.keys(state.p.shortcuts).find((k) => chord && state.p.shortcuts[k] === chord)
      if (
        !action ||
        (ev.target.closest?.('input,textarea,select,[contenteditable]') &&
          !chord.includes('+') &&
          chord !== 'Escape') ||
        (chord === 'Space' && ev.target.closest?.('button,summary'))
      )
        return
      if (ev.type === 'keyup' && !(action === 'tap' && state.p.hold)) return
      ev.preventDefault()
      if (action === 'settings') navigate('settings')
      else if (action === 'lock') call('lock')
      else if (page === 'home')
        window.dispatchEvent(new CustomEvent('action', { detail: { action, up: ev.type === 'keyup' } }))
    }
    window.addEventListener('keydown', handle)
    window.addEventListener('keyup', handle)
    return () => {
      window.removeEventListener('keydown', handle)
      window.removeEventListener('keyup', handle)
    }
  }, [state, page])
  return (
    <>
      <header>
        <Brand />
        <div id="centerbar" />
        <div className="row">
          <Button
            label={state.open ? 'lock' : 'unlock'}
            only
            icon={state.open ? LockOpen : Lock}
            onClick={() => (state.open ? call('lock') : navigate('settings'))}
          />
          <Button label="settings" only icon={Settings2} onClick={() => navigate('settings')} />
          <Button label="menu" icon={Menu} onClick={() => M(!menu)} />
        </div>
      </header>
      {menu && (
        <Modal close={() => M(false)}>
          <div className="stack">
            {['home', 'machines', 'manageMachines', 'drawings', 'knowledge', 'settings'].map((x) => (
              <Button
                key={x}
                label={x}
                onClick={() => {
                  M(false)
                  navigate(x)
                }}
              />
            ))}
          </div>
        </Modal>
      )}
      <ErrorBox />
      {page === 'drawings' ? (
        <Drawings />
      ) : page === 'knowledge' ? (
        <Knowledge />
      ) : page === 'machines' || page === 'manageMachines' ? (
        <Machines admin={page === 'manageMachines'} />
      ) : page === 'settings' ? (
        <Settings />
      ) : page === 'history' ? (
        <Home key="history" historyOpen />
      ) : page === 'home' ? (
        <Home key="home" />
      ) : (
        <main>
          <Button label="home" onClick={() => navigate('home')} />
          <h1>{t(page)}</h1>
          {page === 'settings' && (
            <>
              <Providers />
              <Roles />
              <VoiceSettings />
            </>
          )}
        </main>
      )}
    </>
  )
}
function App() {
  const [state, S] = useState(null),
    [error, setError] = useState(''),
    [page, G] = useState('home'),
    [pending, D] = useState('')
  const refresh = async () => S((await device.call('state')).value)
  async function call(op, data) {
    setError('')
    const r = await device.call(op, data)
    await refresh()
    if (r.error) {
      setError(r.error)
      return false
    }
    return r.value ?? true
  }
  useEffect(() => {
    refresh()
    let last = 0
    function touch() {
      if (Date.now() - last > 5000) {
        device.call('activity')
        last = Date.now()
      }
    }
    window.addEventListener('keydown', touch)
    window.addEventListener('pointerdown', touch)
    device.subscribe((e) => {
      if (e.type === 'lock') refresh()
      if (e.type === 'error') setError(e.key)
    })
  }, [])
  useEffect(() => {
    if (state?.open) {
      const id = setInterval(refresh, 2000)
      return () => clearInterval(id)
    }
  }, [state?.open])
  if (!state) return null
  const { p, step, open } = state,
    t = (...a) => translate(p.lang, ...a)
  document.documentElement.lang = p.lang
  document.documentElement.style.fontSize = (17 * (p.size || 100)) / 100 + 'px'
  document.documentElement.dataset.theme =
    p.theme === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : p.theme
  document.documentElement.dataset.motion = p.motion || 'full'
  const setup = (d) => call('setup', { step, ...d }),
    set = async (d) => {
      const r = await call('settings', d)
      if (r) window.dispatchEvent(new Event('saved'))
      return r
    }
  const admin = (x) => !['home', 'machines'].includes(x)
  function navigate(x) {
    window.scrollTo(0, 0)
    setError('')
    if (admin(x) && !open) return D(x)
    if (admin(page) && !admin(x) && p.leave) call('lock')
    G(x)
  }
  const required = !open && ((step < 13 && state.pin) || (step === 13 && admin(page)))
  return (
    <Context.Provider value={{ state, t, call, refresh, setup, set, page, navigate, error, setError }}>
      {required || pending ? (
        <main className="wizard">
          <div>
            <Pin
              done={() => {
                if (pending) G(pending)
                D('')
              }}
              close={
                step === 13
                  ? () => {
                      D('')
                      G('home')
                      setError('')
                    }
                  : null
              }
            />
            <ErrorBox />
          </div>
        </main>
      ) : step < 13 ? (
        <Wizard />
      ) : (
        <Shell />
      )}
      <VaultGate />
      <Traffic />
      <footer>
        <ShieldCheck size={18} />
        <span>
          <b>{t('ai')}</b> · {t('notice')}
        </span>
      </footer>
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')).render(<App />)
