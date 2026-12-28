const { app, dialog, session } = require('electron')
const { archive, snapshot } = require('./core/transfer.cjs'),
  { move, erase } = require('./core/paths.cjs'),
  { check } = require('./core/store.cjs')
const fs = require('node:fs')
module.exports = function attach(s, win, loc) {
  s.location = loc
  if (require('./core/retired.cjs').remove(s.db)) s.save()
  const schedule = () => {
    try {
      s.scheduled()
    } catch {
      s.emit({ type: 'error', key: 'backupError' })
    }
  }
  setInterval(schedule, 3600000).unref()
  if (s.db.step === 13) schedule()
  Object.assign(s.handlers, {
    async exportMachine(s, { id, ids, ext }) {
      const format = require('./core/machineFile.cjs')
      const m = ids?.length ? { name: 'Mexpol Catalogue' } : format.find(s, id)
      const extension = ext === 'mm' ? 'mm' : 'mexpolmachine'
      check(m, 'notFound')
      const r = await dialog.showSaveDialog(win, {
        defaultPath: m.name.replace(/[^a-z0-9._ -]/gi, '_') + '.' + extension,
        filters: [{ name: 'Mexpol Machine', extensions: ['mexpolmachine', 'mm'] }],
      })
      if (r.canceled) return 'cancelled'
      s.guard()
      fs.writeFileSync(r.filePath, format.encode(s, ids || id), { mode: 0o600 })
      return 'saved'
    },
    async importMachine(s) {
      const r = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: 'Mexpol Machine', extensions: ['mexpolmachine', 'mm'] }],
      })
      if (r.canceled) return 'cancelled'
      s.guard()
      check(fs.statSync(r.filePaths[0]).size <= 310e6, 'tooLarge')
      return require('./core/machineFile.cjs').decode(s, fs.readFileSync(r.filePaths[0]))
    },
    async export(s, d) {
      const ext = ['json', 'md'].includes(d.format) ? d.format : 'mexpol'
      const r = await dialog.showSaveDialog(win, {
        defaultPath: 'Mexpol.' + ext,
        filters: [{ name: 'Mexpol AI', extensions: [ext] }],
      })
      if (r.canceled) return 'cancelled'
      s.guard()
      let bytes
      if (ext === 'mexpol') bytes = archive(s, d)
      else {
        const data = snapshot(s, { chats: true, selected: d.selected })
        bytes =
          ext === 'json'
            ? JSON.stringify(data, null, 2)
            : '---\ngeneratedBy: Mexpol AI\naiGenerated: true\n---\n' +
              data.chats
                .map(
                  (c) =>
                    '# ' +
                    c.title +
                    '\n\n' +
                    c.turns
                      .map(
                        (t) =>
                          '## ' +
                          t.question +
                          '\n\n' +
                          t.answer.speak +
                          '\n\n```json\n' +
                          JSON.stringify({ tools: t.answer.trace, sources: t.answer.sources }, null, 2) +
                          '\n```',
                      )
                      .join('\n\n'),
                )
                .join('\n\n')
      }
      fs.writeFileSync(r.filePath, bytes, { mode: 0o600 })
      return 'saved'
    },
    async folder(s, d) {
      if (d.action === 'unschedule') {
        delete s.db.schedule
        s.save()
        return
      }
      let dir
      if (!d.portable) {
        const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] })
        if (r.canceled) return
        dir = r.filePaths[0]
      }
      s.guard()
      if (d.action === 'schedule') {
        s.db.schedule = dir
        s.save()
        return
      }
      check(!s.requests.size)
      move(s, loc, dir, d.portable)
    },
    async erase(s, d) {
      check(d.phrase === 'DELETE MEXPOL')
      erase(s)
      await session.defaultSession.clearStorageData()
      await session.defaultSession.clearCache()
      if (app.isPackaged) app.relaunch()
      app.quit()
    },
  })
}
