const { contextBridge, ipcRenderer } = require('electron')
contextBridge.exposeInMainWorld('device', {
  call: (op, data) => ipcRenderer.invoke('command', op, data),
  subscribe: (fn) => {
    const handler = (_, e) => fn(e)
    ipcRenderer.on('progress', handler)
    return () => ipcRenderer.removeListener('progress', handler)
  },
})
