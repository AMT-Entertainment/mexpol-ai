const { _electron } = require('playwright-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  assert = require('assert/strict')
;(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mexpol-'))
  const app = await _electron.launch({ args: ['.'], env: { ...process.env, MEXPOL_TEST: dir } })
  try {
    const w = await app.firstWindow()
    w.setDefaultTimeout(5000)
    w.on('pageerror', (e) => console.error(e))
    w.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text())
    })
    await w.getByText('Choose your language').waitFor()
    if (process.env.SHOT) await w.screenshot({ path: '/tmp/mex.png' })
    await w.getByText('Deutsch', { exact: true }).click()
    await w.getByText('Weiter').click()
    await w.getByText('Weiter').click()
    await w.locator('input').first().waitFor()
    for (const i of await w.locator('input').all()) await i.fill('7639')
    await w.getByText('Weiter').click()
    await w.locator('code').waitFor()
    await w.locator('[type=checkbox]').check()
    await w.getByText('Weiter').click()
    await w.waitForFunction(async () => (await device.call('state')).value.step === 3)
    assert.equal((await w.evaluate(() => device.call('state'))).value.step, 3)
    const result = await w.evaluate(async (fixture) => {
      const call = async (op, data) => {
        const r = await device.call(op, data)
        if (r.error) throw Error(r.error)
        return r.value
      }
      await call('provider', {
        name: 'Offline',
        preset: 'Ollama',
        hosting: 'local',
        url: 'http://localhost:11434/v1',
        skip: true,
        consent: true,
        models: [{ id: 'gpt-oss-20b' }],
      })
      await call('saveMachine',{machine:fixture})
      await call('step', { step: 13 })
      return (await call('ask', { question: 'Wie viele U/min für Edelstahl, 12 mm Bohrer, TBA?' })).answer
        .headline
    },require('./legacy.cjs').seed().machines[0])
    assert.equal(result, '531 rpm')
    await w.reload()
    await w.locator('.entry textarea').waitFor()
    if (process.env.SHOT) await w.screenshot({ path: '/tmp/mexidle.png', scale: 'css' })
    await w.locator('.entry textarea').fill('TUB 400 max rpm')
    await w.locator('.entry textarea').press('Enter')
    await w.getByText(/2120 rpm/).waitFor()
    if (process.env.SHOT) await w.screenshot({ path: '/tmp/mexhome.png', scale: 'css' })
    assert.equal(await w.locator('.slider').count(), 1)
    await w.locator('header>.row>button').first().click()
    await w.locator('.pin input').first().fill('7639')
    await w.locator('.pin button.primary').click()
    await w.locator('.columns').waitFor()
    await w.locator('.sidebar button').nth(4).click()
    await w.locator('.shortcut button').first().click()
    await w.keyboard.press('Alt+KeyB')
    await w.getByText('Alt+B', { exact: true }).waitFor()
    await w.locator('.wide .spread button').first().click()
    await w.locator('.orb').waitFor()
    await w.waitForFunction(async () => !(await device.call('state')).value.open)
    await w.locator('header>.row>button').last().click()
    await w.getByRole('button', { name: 'Wissen', exact: true }).click()
    await w.locator('.pin input').first().fill('7639')
    await w.locator('.pin button.primary').click()
    await w.locator('textarea').fill('Codewort: MEXTEST')
    await w.getByRole('button', { name: 'Speichern', exact: true }).click()
    await w.waitForFunction(
      async () => (await device.call('state')).value.sheets?.global?.text === 'Codewort: MEXTEST',
    )
    await w.getByRole('button', { name: 'Geprüfte Fragen' }).click()
    await w.getByRole('button', { name: 'Fragen', exact: true }).click()
    await w.locator('.entry textarea').fill('TBA Z travel')
    await w.locator('.entry textarea').press('Enter')
    await w.getByRole('button', { name: 'Jetzt ergänzen' }).click()
    await w.locator('dialog .pin input').first().fill('7639')
    await w.locator('dialog .pin button.primary').click()
    await w.locator('dialog input[type=number]').fill('123')
    await w.getByRole('button', { name: 'Speichern und fortfahren' }).click()
    await w.getByText('123 mm', { exact: true }).waitFor()
    await w.getByRole('button', { name: 'Foto anhängen' }).click()
    const c = require('@napi-rs/canvas').createCanvas(480, 240)
    const context = c.getContext('2d')
    context.fillStyle = '#eee'
    context.fillRect(0, 0, 480, 240)
    await w
      .locator('dialog input[type=file]')
      .setInputFiles({ name: 'fixture.png', mimeType: 'image/png', buffer: c.toBuffer('image/png') })
    await w.getByRole('button', { name: 'Zuschneiden' }).click()
    await w.waitForFunction(() => document.querySelector('.photoEdit img')?.naturalWidth === 384)
    await w.keyboard.press('Escape')
    console.log('Electron smoke OK')
  } finally {
    await app.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
