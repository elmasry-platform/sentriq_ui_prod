import { chromium } from 'playwright-core'
import fs from 'node:fs'

const FORM_ID = '21273b97-c562-4056-861a-9bf6e35121ff'
const BASE = 'http://127.0.0.1:8099'
const USER = fs.readFileSync('/home/sandbox/.vault/test-hse-admin-test-invalid-33ebf1/username', 'utf8').trim()
const PASS = fs.readFileSync('/home/sandbox/.vault/test-hse-admin-test-invalid-33ebf1/password', 'utf8').trim()

const log = (...args) => console.log(...args)
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] })
const page = await browser.newPage({ viewport: { width: 1422, height: 900 } })
page.on('console', m => { if (m.type() === 'error') log('CONSOLE', m.text().slice(0, 160)) })

async function signIn() {
  await page.goto(BASE + '/signin', { waitUntil: 'networkidle' })
  await page.fill('input[type=email]', USER)
  await page.fill('input[type=password]', PASS)
  await page.click('button[type=submit]')
  await page.waitForTimeout(3500)
}

async function openBuilder() {
  await page.goto(BASE + '/hse/forms/builder?formId=' + FORM_ID, { waitUntil: 'networkidle' })
  await page.waitForTimeout(3000)
  const retry = page.locator('button', { hasText: 'Try again' })
  if (await retry.count()) {
    log('builder: retry state, reloading once')
    await retry.first().click()
    await page.waitForTimeout(3000)
  }
}

const optionInputs = () => page.locator('fieldset:has(legend:text-is("Answer options")) input.sq-input')

async function optionValues() {
  const inputs = optionInputs()
  const count = await inputs.count()
  const values = []
  for (let i = 0; i < count; i++) values.push(await inputs.nth(i).inputValue())
  return values
}

await signIn()
await openBuilder()

const heading = await page.locator('text=SENTRIQ FIELD').count()
log('builder loaded, device open?', heading)

// select the first question in the outline
await page.locator('button', { hasText: 'q1' }).first().click()
await page.waitForTimeout(500)
const typeValue = await page.locator('select.sq-select').first().inputValue()
log('field type of q1:', typeValue)
log('options before:', JSON.stringify(await optionValues()))
await page.screenshot({ path: '/tmp/builder-en-properties.png' })

// add a third option with both labels
await page.locator('button', { hasText: 'Add option' }).click()
await page.waitForTimeout(300)
const inputs = optionInputs()
const count = await inputs.count()
log('option inputs after add:', count)
await inputs.nth(count - 2).fill('7777')
await inputs.nth(count - 1).fill('سبعة')
log('options edited:', JSON.stringify(await optionValues()))
await page.screenshot({ path: '/tmp/builder-en-options.png' })

// save
await page.locator('button', { hasText: 'Save Progress' }).click()
await page.waitForTimeout(3500)
const notice = await page.locator('text=Saved').count()
const errorText = await page.locator('[role=alert], .text-\\[\\#B53717\\]').allInnerTexts().catch(() => [])
log('saved notice:', notice, 'errors:', JSON.stringify(errorText.slice(0, 3)))
await page.screenshot({ path: '/tmp/builder-en-saved.png' })

// reload and check the options survived
await openBuilder()
await page.locator('button', { hasText: 'q1' }).first().click()
await page.waitForTimeout(800)
log('options after reload:', JSON.stringify(await optionValues()))

// the live field device on the multiple choice question
await page.locator('button', { hasText: 'Live Field Device' }).click()
await page.waitForTimeout(600)
const deviceOptions = await page.locator('[data-device-type] div').allInnerTexts()
log('device shows:', JSON.stringify(deviceOptions.slice(0, 8)))
await page.screenshot({ path: '/tmp/builder-en-device-mcq.png' })

// a photo question's device
await page.locator('button', { hasText: 'Question 2' }).first().click()
await page.waitForTimeout(400)
const typeSelect = page.locator('select.sq-select').first()
await page.locator('button', { hasText: 'Properties' }).click()
await typeSelect.selectOption('photo')
await page.waitForTimeout(400)
await page.locator('button', { hasText: 'Live Field Device' }).click()
await page.waitForTimeout(400)
const photoDevice = await page.locator('[data-device-type]').allInnerTexts()
log('photo device:', JSON.stringify(photoDevice))
await page.screenshot({ path: '/tmp/builder-en-device-photo.png' })

// Arabic
await page.locator('button', { hasText: 'العربية' }).first().click()
await page.waitForTimeout(1500)
await page.screenshot({ path: '/tmp/builder-ar.png' })
log('AR url:', page.url())

await browser.close()
log('VERIFY DONE')
