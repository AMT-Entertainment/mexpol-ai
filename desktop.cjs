const { app, BrowserWindow, ipcMain, session, dialog } = require('electron')
const path = require('node:path'),
  { pathToFileURL } = require('node:url')
const { Application: Store } = require('./core/application.cjs')
if (!app.isPackaged && process.env.MEXPOL_TEST) app.setPath('userData', process.env.MEXPOL_TEST)
const { protocol, net } = require('electron')
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'mexpol',
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
])
const url = 'mexpol://app/index.html'
app.commandLine.appendSwitch('disable-background-networking')
if (!app.requestSingleInstanceLock()) app.quit()
else
  app.whenReady().then(() => {
    const win = new BrowserWindow({
      width: 1230,
      height: 890,
      minWidth: 760,
      minHeight: 660,
      backgroundColor: '#f6f8fc',
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, 'preload.cjs'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    })
    const wc = win.webContents
    const loc = require('./core/paths.cjs').location(
      app.getPath('userData'),
      process.env.PORTABLE_EXECUTABLE_DIR || path.dirname(app.getPath('exe')),
    )
    const store = new Store(loc.dir, (e) => {
      if (!wc.isDestroyed()) wc.send('progress', e)
    })
    require('./desktop-transfer.cjs')(store, win, loc)
    const { globalShortcut, Menu, shell } = require('electron')
    Menu.setApplicationMenu(
      process.platform === 'darwin'
        ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }])
        : null,
    )
    store.bind = () => {
      globalShortcut.unregisterAll()
      if (store.p.globalKey) {
        const key = store.p.shortcuts.tap
        if (
          !key.includes('+') ||
          !globalShortcut.register(key.replace('Mod', 'CommandOrControl'), () =>
            store.emit({ type: 'hotkey' }),
          )
        )
          throw Error('keyFailed')
      }
    }
    try {
      store.bind()
    } catch {
      store.p.globalKey = false
    }
    store.daily()
    setInterval(() => store.daily(), 3600000).unref()
    protocol.handle('mexpol', (req) => {
      const { hostname, pathname } = new URL(req.url)
      if (hostname !== 'app') return new Response(null, { status: 403 })
      if (pathname === '/index.html' || /^\/bundle\/[a-zA-Z0-9._-]+$/.test(pathname)) {
        const asset = path.join(__dirname, pathname.slice(1))
        if (pathname.endsWith('.mjs'))
          return new Response(require('fs').readFileSync(asset), {
            headers: { 'content-type': 'text/javascript' },
          })
        if (pathname.endsWith('.wasm'))
          return new Response(require('fs').readFileSync(asset), {
            headers: { 'content-type': 'application/wasm' },
          })
        return net.fetch(pathToFileURL(asset).href)
      }
      const file = require('./core/whisper.json').files.find((f) => pathname === '/models/whisper/' + f.name)
      if (file && require('fs').existsSync(store.file('whisper/' + file.name)))
        return net.fetch(pathToFileURL(store.file('whisper/' + file.name)).href)
      return new Response(null, { status: 404 })
    })
    wc.setWindowOpenHandler(() => ({ action: 'deny' }))
    wc.on('will-navigate', (e) => e.preventDefault())
    session.defaultSession.setPermissionRequestHandler((web, p, cb) =>
      cb(web === wc && web.getURL() === url && ['media', 'clipboard-sanitized-write'].includes(p)),
    )
    session.defaultSession.webRequest.onBeforeRequest(
      { urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] },
      (_, cb) => cb({ cancel: true }),
    )
    ipcMain.handle('command', async (e, op, d) => {
      if (e.sender !== wc || e.senderFrame !== wc.mainFrame || e.senderFrame.url !== url)
        return { error: 'invalid' }
      try {
        if (op === 'openWeb') {
          const link = require('./core/web.cjs').safeLink(d.url)
          if (!link || store.p.local || store.p.webSearch === false) return { error: 'webDisabled' }
          await shell.openExternal(link)
          return {}
        }
        if (op === 'logs') {
          store.guard()
          require('fs').mkdirSync(store.file('logs'), { recursive: true })
          if (await shell.openPath(store.file('logs'))) throw Error('invalid')
          return {}
        }
        if (op === 'saveCode') {
          store.guard()
          const r = await dialog.showSaveDialog(win, { defaultPath: 'Mexpol.txt' })
          if (r.filePath) {
            store.guard()
            require('fs').writeFileSync(r.filePath, String(d.code), { mode: 0o600 })
          }
          return {}
        }
        return { value: await store.command(op, d) }
      } catch (err) {
        require('./core/settings.cjs').log(store, 'command-failed')
        return { error: /^[a-zA-Z]+$/.test(err.message) ? err.message : 'invalid' }
      }
    })
    win.loadURL(url)
    app.on('second-instance', () => {
      win.restore()
      win.focus()
    })
  })
app.on('window-all-closed', () => app.quit())
