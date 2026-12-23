const { _electron } = require('playwright-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  assert = require('assert/strict')
;(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mex-app-'))
  const executablePath =
    process.env.MEXPOL_BINARY || path.resolve('dist/work/mac-arm64/Mexpol AI.app/Contents/MacOS/Mexpol AI')
  const app = await _electron.launch({
    executablePath,
    args: ['--user-data-dir=' + dir, '--mute-audio'],
    timeout: 15000,
  })
  try {
    const w = await app.firstWindow()
    w.setDefaultTimeout(5000)
    w.on('pageerror', (e) => console.error(e))
    w.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text().slice(0, 200))
    })
    const fresh = await app.evaluate(({ app }) => [app.isPackaged, app.getPath('userData'), app.getName()])
    console.log(fresh)
    assert.equal(fresh[1], fs.realpathSync(dir))
    const click = (label) => w.getByRole('button', { name: label, exact: true }).first().click()
    const next = async (n) => {
      await w.locator('.s' + n + ' nav .primary').click()
      if (n < 12) await w.locator('.s' + (n + 1)).waitFor()
    }
    await next(0)
    await next(1)
    for (const i of await w.locator('.pin input').all()) await i.fill('7639')
    await w.locator('.pin button.primary').click()
    await w.locator('[type=checkbox]').first().check()
    await w.locator('.recovery button.primary').click()
    await w.locator('.s3 select').first().selectOption('Ollama')
    await w.getByLabel('Allow this provider', { exact: false }).check()
    await w.getByLabel('Continue without testing').check()
    await w.getByLabel('Model ID', { exact: true }).fill('openai/gpt-oss-20b')
    await click('Save')
    await w.getByText('http://localhost:11434/v1', { exact: false }).first().waitFor()
    for (const n of [3, 4, 5, 6, 7, 8, 9]) await next(n)
    await click('Load sample data (TBA / TUB)')
    await w.waitForFunction(async () => (await device.call('state')).value.machines.length === 2)
    await next(10)
    await next(11)
    await next(12)
    await w.locator('.entry textarea').fill('TBA rpm 12 mm drill stainless steel')
    await w.locator('.entry textarea').press('Enter')
    await w.getByText('531 rpm', { exact: true }).first().waitFor()
    console.log('13-step wizard and RPM passed')
    const localPdf = await app.evaluate(async ({ app }, data) => {
      const root = app.getAppPath(),
        load = process.mainModule.require.bind(process.mainModule)
      const docs = load(root + '/core/documents.cjs')
      const parsed = await docs.pdf(Buffer.from(data, 'base64'))
      const preview = await docs.pdf(Buffer.from(data, 'base64'), null, 1)
      const sandbox = load(root + '/core/sandbox.cjs')
      return [parsed.length, preview.startsWith('data:image/'), (await sandbox('return 6*7')).output]
    }, fs.readFileSync('samples/DEMO-AX.pdf').toString('base64'))
    assert.deepEqual(localPdf, [2, true, '42'])
    console.log('Packaged PDF text, page preview and QuickJS passed')
    const check = await app.evaluate(async ({ app }) => {
      const root = app.getAppPath()
      const load = process.mainModule.require.bind(process.mainModule)
      const { calculate } = load(root + '/core/math.cjs')
      const { tokens } = load(root + '/core/documents.cjs')
      return [
        calculate('20+22').value,
        tokens('work').length,
        app.getAppMetrics().reduce((n, m) => n + m.memory.workingSetSize, 0) / 1024,
      ]
    })
    console.log(check)
  } catch (e) {
    const w = await app.firstWindow()
    console.log((await w.locator('body').innerText()).slice(0, 700))
    throw e
  } finally {
    await app.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})().catch((e) => {
  console.error(e.message.slice(0, 800))
  process.exitCode = 1
})
