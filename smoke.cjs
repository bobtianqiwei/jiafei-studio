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
    await page.addInitScript(() => {
      const input = { id: 'test' }
      const access = { inputs: new Map([[input.id, input]]) }
      navigator.requestMIDIAccess = async () => access
      window.midi = (...data) => input.onmidimessage({ data })
      window.disconnectMidi = () => {
        access.inputs.clear()
        access.onstatechange()
      }
      const createGain = AudioContext.prototype.createGain
      AudioContext.prototype.createGain = function () {
        const gain = createGain.call(this)
        const meter = this.createAnalyser()
        gain.connect(meter)
        const samples = new Float32Array(meter.fftSize)
        window.audible = () => {
          meter.getFloatTimeDomainData(samples)
          return samples.some(x => Math.abs(x) > 0.001)
        }
        return gain
      }
    })
    await page.route('**/voice.wav', route => route.fulfill({ status: 404 }))
    await page.goto(process.argv[2] || 'http://127.0.0.1:5173/')
    await page.getByText('Synth voice', {exact:true}).waitFor()
    await page.click('#midi')
    await page.getByText('MIDI connected').waitFor()
    await page.evaluate(() => window.midi(144, 60, 100))
    await page.waitForTimeout(1600)
    assert.ok(await page.evaluate(() => window.audible()))
    await page.evaluate(() => window.midi(128, 60, 0))
    await page.waitForFunction(() => !window.audible())
    await page.keyboard.down('a')
    await page.evaluate(() => window.midi(144, 64, 100))
    await page.waitForFunction(() => document.querySelectorAll('#keys .held').length === 2)
    await page.evaluate(() => window.disconnectMidi())
    await page.waitForFunction(() => document.querySelectorAll('#keys .held').length === 1)
    await page.keyboard.up('a')
    await page.waitForFunction(() => !document.querySelector('#keys .held'))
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
      for (let i = 0; i < 8; i++) t.addNote({midi:key+i,time:i*.5,duration:i===7?3:.42,velocity:.8})
    }
    await page.click('#import')
    await page.setInputFiles('#file',{name:'test.mid',mimeType:'audio/midi',buffer:Buffer.from(m.toArray())})
    await page.waitForFunction(() => document.querySelector('#tempo').value === '110')
    assert.equal(await notes.count(),8)
    assert.equal(await page.locator('#track option').count(),2)
    const sustained = page.waitForEvent('download')
    await page.click('#export')
    const longWav = await fs.readFile(await (await sustained).path())
    for (let i = 4; i <= 6.25; i += 0.25) {
      const start = 44 + 2 * Math.round(22050 * i)
      assert.ok(longWav.subarray(start, start + 4410).some(x => x))
    }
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
