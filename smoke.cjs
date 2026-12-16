// smoke.cjs developed by Bob Tianqi Wei
const { chromium } = require('playwright-core')
const { Midi } = require('@tonejs/midi')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')

async function run() {
  const browser = await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e))
    await page.route('**/voice.wav', route => route.fulfill({ status: 404 }))
    await page.goto(process.argv[2] || 'http://127.0.0.1:5173/')
    await page.getByText('Synth voice', {exact:true}).waitFor()
    const notes = page.locator('.note')
    assert.equal(await notes.count(), 24)
    await page.click('#play')
    const download = page.waitForEvent('download')
    await page.click('#export')
    const wav = await fs.readFile(await (await download).path())
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
    assert.ok(wav.subarray(44).some(x => x))
    await page.click('#import')
    await page.setInputFiles('#file', {name:'test.wav', mimeType:'audio/wav', buffer:wav})
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('notes ·'), null, {timeout: 90000})
    assert.ok(await notes.count() > 0)
    const m = new Midi()
    m.header.setTempo(110)
    for (const key of [48,60]) {
      const t = m.addTrack()
      for (let i = 0; i < 8; i++) t.addNote({midi:key+i,time:i*.5,duration:.42,velocity:.8})
    }
    await page.click('#import')
    await page.setInputFiles('#file',{name:'test.mid',mimeType:'audio/midi',buffer:Buffer.from(m.toArray())})
    await page.waitForFunction(() => document.querySelector('#tempo').value === '110')
    assert.equal(await notes.count(),8)
    assert.equal(await page.locator('#track option').count(),2)
    await notes.first().click()
    await page.selectOption('#syllable','20')
    assert.equal(await notes.first().textContent(),'Ah')
    await page.click('#back')
    await page.setInputFiles('#file',{name:'back.wav',mimeType:'audio/wav',buffer:wav})
    await page.waitForFunction(() => document.querySelector('#track').length === 3)
    await page.click('#random')
    await page.click('#stop')
    assert.deepEqual(errors,[])
    console.log('Audio, MIDI, editing and export passed')
  } finally {
    await browser.close()
  }
}
run()
