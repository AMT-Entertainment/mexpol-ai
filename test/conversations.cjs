const { _electron } = require('playwright-core'),
  fs = require('fs'),
  os = require('os'),
  path = require('path'),
  assert = require('assert/strict')
const { PDFDocument, rgb } = require('pdf-lib')
async function fixture(name, text) {
  const doc = await PDFDocument.create()
  const page = doc.addPage([680, 400])
  page.drawText(text, { x: 40, y: 350, size: 16 })
  page.drawRectangle({
    x: 70,
    y: 50,
    width: 540,
    height: 200,
    color: rgb(1, 1, 1),
    borderColor: rgb(0, 0, 0),
    borderWidth: 2,
  })
  page.drawCircle({ x: 190, y: 150, size: 68, borderWidth: 2 })
  page.drawCircle({ x: 490, y: 150, size: 48, borderWidth: 2 })
  return { name, mimeType: 'application/pdf', buffer: Buffer.from(await doc.save()) }
}
;(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mex-chat-'))
  const executablePath = process.env.MEXPOL_BINARY
  const app = await _electron.launch({
    executablePath,
    args: [executablePath ? '--user-data-dir=' + dir : '.', '--mute-audio'],
    env: { ...process.env, MEXPOL_TEST: dir },
  })
  const w = await app.firstWindow()
  w.setDefaultTimeout(7500)
  const errors = []
  w.on('pageerror', (e) => {
    errors.push(e)
    console.error(e.message)
  })
  async function shot(name) {
    if (process.env.SHOT) await w.screenshot({ path: '/tmp/mx-' + name + '.png', scale: 'css' })
  }
  const click = (name, root = w) => root.getByRole('button', { name, exact: true }).first().click()
  const ask = async (text) => {
    const entry = w.locator('.entry textarea')
    const n = await w.locator('.answer').count()
    await entry.fill(text)
    await entry.press('Enter')
    await w.locator('.answer').nth(n).waitFor()
  }
  const modal = w.locator('dialog[open]').last()
  try {
    await w.waitForSelector('header')
    await w.evaluate(async () => {
      const cmd = async (op, d) => {
        const r = await device.call(op, d)
        if (r.error) throw Error(r.error)
      }
      await cmd('enroll', { pin: '8291' })
      await cmd('confirm')
      await cmd('provider', {
        name: 'test',
        preset: 'Ollama',
        hosting: 'local',
        url: 'http://127.0.0.1:1/v1',
        skip: true,
        consent: true,
        models: [{ id: 'gpt-oss-20b' }],
      })
      await cmd('settings', { speak: false, theme: 'dark', retries: 0, motion: 'off', leave: false })
      await cmd('sample')
      await cmd('step', { step: 13 })
      await cmd('unlock', { pin: '8291' })
    })
    await w.reload()
    await w.locator('.orb').waitFor()
    const picker = w.locator('header .machine select')
    assert.equal(await picker.locator('optgroup option').count(), 87)
    await picker.selectOption('demo:TUS 325')
    await ask('What is its maximum spindle speed?')
    assert.match(await w.locator('.answer').last().innerText(), /2200/)
    await picker.selectOption('')
    await shot('dark')
    await ask('test')
    await ask('TBA rpm 12 mm drill stainless steel')
    await ask('Thank you!')
    const last = w.locator('.answer').last()
    assert(!(await last.innerText()).includes('DEMO'))
    assert.equal(await last.locator('details').count(), 0)
    await shot('thread')
    await click('Formulas')
    await modal.getByLabel('vc', { exact: true }).fill('120')
    await modal.getByLabel('d', { exact: true }).fill('10')
    await click('Calculate', modal)
    await last.locator('.message strong').waitFor()
    await click('Technical drawings')
    await w
      .locator('.drop input')
      .setInputFiles([
        await fixture('XY.pdf', 'XY · fixture for test'),
        await fixture('ZX.pdf', 'ZX · fixture for test'),
      ])
    await click('Add drawings')
    await w.locator('.preview img').nth(1).waitFor()
    await click('Ask')
    await w.locator('.answer').nth(3).waitFor()
    await ask('Show drawing XY and ZX')
    const pics = w.locator('.answer .preview')
    await pics.nth(1).scrollIntoViewIfNeeded()
    await pics.nth(1).locator('img').waitFor()
    await shot('inline')
    await pics.first().click()
    await modal.locator('img').waitFor()
    assert.match(await modal.innerText(), /XY/)
    await w.keyboard.press('ArrowRight')
    await modal.locator('img[alt=ZX]').waitFor()
    await shot('large')
    await click('Previous', modal)
    await modal.locator('img[alt=XY]').waitFor()
    await click('Zoom', modal)
    await click('Fit to window', modal)
    await modal.locator('.exit').click()
    await click('Settings')
    await w.locator('.columns').waitFor()
    await shot('settings')
    await click('Manage machines')
    const card = w.locator('.demoItem').filter({ hasText: 'TUS 325' })
    await card.getByRole('switch').click()
    await w.waitForFunction(async () =>
      (await device.call('state')).value.hiddenMachines.includes('demo:TUS 325'),
    )
    await card.getByRole('switch').click()
    await w.waitForFunction(async () => !(await device.call('state')).value.hiddenMachines.length)
    await w.locator('.demoGrid button').filter({ hasText: 'TUS 325' }).click()
    await modal.getByText('Headstock', { exact: false }).first().click()
    await modal.locator('img').waitFor()
    await modal.locator('.exit').click()
    await click('Create editable copy', modal)
    assert.equal(await w.locator('#field-spindle_rpm_max input[type=number]').inputValue(), '2200')
    await click('Back')
    await click('Add machine')
    const edit = async (text) => {
      const entry = w.locator('.editComposer textarea')
      await entry.fill(text)
      await entry.press('Enter')
      await w.locator('.machineSide:not([inert])').waitFor()
    }
    await edit('Name AX-400')
    assert.equal(await w.getByLabel('Name', { exact: true }).inputValue(), 'AX-400')
    await edit('Set max RPM to 2400 rpm and motor power to 4 kW')
    await shot('editor')
    assert.equal(await w.locator('#field-spindle_rpm_max input[type=number]').inputValue(), '2400')
    await click('Undo')
    assert.equal(await w.locator('#field-spindle_rpm_max input[type=number]').inputValue(), '')
    await w.getByLabel('Name', { exact: true }).fill('AX')
    await w.locator('.drop input').setInputFiles('samples/DEMO-AX.pdf')
    await click('Read text on this device')
    await modal.getByText('Some specifications are missing').waitFor()
    await shot('missing')
    await click('Review fields', modal)
    assert.equal(await w.locator('#field-motor_power input[type=number]').inputValue(), '4')
    await edit('Set motor power to 5 kW')
    await click('Save')
    const chooser = w.waitForEvent('filechooser')
    await click('Add additional PDF', modal)
    await (
      await chooser
    ).setFiles(
      await fixture(
        'supplement.pdf',
        'Z travel 140 mm\nMotor power 4 kW\nSpray nozzle pressure 2 bar\nCoating interval 30 minutes',
      ),
    )
    await click('Read text on this device', modal)
    await modal.getByText('Some specifications are missing').waitFor()
    assert.equal(await w.locator('#field-travel_z input[type=number]').inputValue(), '140')
    assert.equal(await w.locator('#field-motor_power input[type=number]').inputValue(), '5')
    assert.equal(await w.locator('#field-coolant_pressure input[type=number]').inputValue(), '')
    await click('Leave missing values for later', modal)
    w.once('dialog', (d) => d.accept())
    await click('Save')
    await w.waitForFunction(async () => (await device.call('state')).value.machines.length === 3)
    const state = (await w.evaluate(() => device.call('state'))).value
    const docs = state.files.filter((f) => f.scope.includes(state.machines.at(-1).id))
    assert.equal(docs.length, 2)
    for (const doc of docs) assert(fs.existsSync(path.join(dir, 'storage', 'files', doc.hash)))
    await click('Menu')
    await click('Ask', modal)
    await w.locator('.answer').nth(4).waitFor()
    await ask('AX coating interval')
    assert.match(await last.innerText(), /30 minutes/)
    await ask('AX rpm drilling stainless steel 10 mm')
    assert.match(await last.innerText(), /700 rpm/)
    const file = path.join(dir, 'AX.mexpolmachine')
    await app.evaluate(({ dialog }, p) => {
      dialog.showSaveDialog = async () => ({ canceled: false, filePath: p })
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [p] })
    }, file)
    await click('Menu')
    await click('Manage machines', modal)
    await click(
      'Export machine',
      w.locator('.card').filter({ has: w.getByRole('heading', { name: 'AX', exact: true }) }),
    )
    await w.getByText('Saved · AX', { exact: true }).waitFor()
    assert(fs.existsSync(file))
    await click('Import machine')
    await w.getByRole('heading', { name: 'AX (2)', exact: true }).waitFor()
    const imported = (await w.evaluate(() => device.call('state'))).value
    assert.equal(imported.files.filter((f) => f.scope.includes(imported.machines.at(-1).id)).length, 2)
    assert.equal(errors.length, 0)
    console.log(
      'Chat, calculation, PDF drawings, keyboard/lightbox, multi-PDF import, protected edits, saved search and RPM passed',
    )
  } catch (e) {
    await shot('failed')
    console.log((await w.locator('body').innerText()).slice(-800))
    throw e
  } finally {
    await app.close()
    fs.rmSync(dir, { recursive: true, force: true })
  }
})().catch((e) => {
  console.error(e.message.slice(0, 700))
  process.exitCode = 1
})
