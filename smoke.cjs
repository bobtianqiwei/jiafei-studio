// smoke.cjs developed by Bob Tianqi Wei
const { chromium } = require('playwright-core')
const { Midi } = require('@tonejs/midi')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')

async function run() {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--autoplay-policy=no-user-gesture-required'],
  })
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e))
    await page.addInitScript(() => {
      const input = { id: 'test' }
      const access = { inputs: new Map([[input.id, input]]) }
      navigator.requestMIDIAccess = async () => access
      window.midi = (...data) => input.onmidimessage({ data })
      window.noteAt = (timeStamp, pitch) =>
        input.onmidimessage({ data: [144, pitch, 100], timeStamp })
      const start = AudioBufferSourceNode.prototype.start
      window.played = []
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.loop) window.played.push(this.buffer.getChannelData(0).slice())
        return start.apply(this, args)
      }
      window.disconnectMidi = () => {
        access.inputs.clear()
        input.type = 'input'
        input.state = 'disconnected'
        access.onstatechange({ port: input })
      }
      const createGain = AudioContext.prototype.createGain
      AudioContext.prototype.createGain = function () {
        const gain = createGain.call(this)
        const meter = this.createAnalyser()
        gain.connect(meter)
        const samples = new Float32Array(meter.fftSize)
        window.audible = () => {
          meter.getFloatTimeDomainData(samples)
          return samples.some((x) => Math.abs(x) > 0.001)
        }
        return gain
      }
    })
    await page.route('**/voice.wav', (route) => route.fulfill({ status: 404 }))
    await page.goto(process.argv[2] || 'http://127.0.0.1:5173/')
    await page.getByText('Synth voice', { exact: true }).waitFor()
    await page.getByText('MIDI connected').waitFor()
    await page.evaluate(() => {
      window.noteAt(100, 60)
      window.noteAt(161, 64)
      window.noteAt(195, 67)
    })
    const audio = await fs.readFile('audio.js', 'base64')
    const { sing, synth } = await import('data:text/javascript;base64,' + audio)
    const [mei, ci] = synth(['e', 'i'])
    const fx = { robot: 100, formant: 2, repeat: 0, vibrato: 0, drive: 8 }
    const checkVoice = async (i, sample, pitch) => {
      const strength = (100 - 1) / 126
      const expected = sing(sample, pitch, 0.55, {...fx,vibrato:4*strength,drive:8+6*strength}, {})
      const actual = await page.evaluate(
        (i) => Array.from(window.played[i].subarray(0, 600)),
        i,
      )
      assert.ok(actual.every((v, j) => Math.abs(v - expected[j]) < 0.0001))
    }
    await checkVoice(0, mei, 60)
    await checkVoice(1, mei, 64)
    await checkVoice(2, mei, 67)
    await page.evaluate(() => window.noteAt(230, 72))
    await checkVoice(3, ci, 72)
    await page.waitForTimeout(1600)
    assert.ok(await page.evaluate(() => window.audible()))
    await page.evaluate(() => {
      for (const p of [60, 64, 67, 72]) window.midi(128, p, 0)
    })
    assert.equal(await page.locator('#keys .held').count(),0)
    await page.waitForFunction(() => !window.audible())
    await page.keyboard.down('a')
    await page.evaluate(() => window.midi(144, 64, 100))
    await page.waitForFunction(
      () => document.querySelectorAll('#keys .held').length === 2,
    )
    await page.evaluate(() => window.disconnectMidi())
    await page.waitForFunction(
      () => document.querySelectorAll('#keys .held').length === 1,
    )
    await page.keyboard.up('a')
    await page.waitForFunction(() => !document.querySelector('#keys .held'))
    for (const name of ['Vibrato', 'Distortion']) {
      const high = page.getByLabel(name + ' maximum')
      const low = page.getByLabel(name + ' minimum')
      await high.press('End')
      await low.press('End')
      await high.press('Home')
      assert.equal(await high.inputValue(), '100')
      await low.press('Home')
      assert.equal(await low.inputValue(), '0')
    }
    await page.click('#reset')
    assert.equal(await page.getByLabel('Vibrato maximum').inputValue(), '4')
    assert.equal(await page.getByLabel('Distortion maximum').inputValue(), '14')
    const notes = page.locator('.note')
    assert.equal(await notes.count(), 98)
    assert.equal(await page.locator('.trilled').count(),5)
    await page.click('#preferences')
    await page.fill('#liveMs','125')
    await page.press('#liveMs','Tab')
    assert.equal(await page.evaluate(()=>localStorage.getItem('jiafei.liveMs')),'125')
    await page.click('#defaults')
    await page.keyboard.press('Escape')
    await page.locator('.trilled').first().click()
    await page.click('#trill')
    assert.equal(await page.locator('.trilled').count(),4)
    await page.click('#trill')
    assert.deepEqual((await notes.allTextContents()).slice(0, 6), [
      'Mei',
      'Mei',
      'Ci',
      'Ci',
      'Dou',
      'Dou',
    ])
    assert.equal(await page.inputValue('#tempo'), '120')
    await page.click('#play')
    const download = page.waitForEvent('download')
    await page.click('#export')
    const wav = await fs.readFile(await (await download).path())
    assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
    assert.ok(wav.subarray(44).some((x) => x))
    await page.click('#import')
    await page.setInputFiles('#file', {
      name: 'test.wav',
      mimeType: 'audio/wav',
      buffer: wav,
    })
    await page.waitForFunction(
      () => document.querySelector('#status').textContent.includes('notes ·'),
      null,
      { timeout: 90000 },
    )
    assert.ok((await notes.count()) > 0)
    const m = new Midi()
    m.header.setTempo(110)
    for (const key of [48, 60]) {
      const t = m.addTrack()
      for (let i = 0; i < 8; i++)
        t.addNote({
          midi: key + i,
          time: i === 1 ? 0.03 : i * 0.5,
          duration: i === 7 ? 3 : 0.42,
          velocity: 0.8,
        })
    }
    await page.click('#import')
    await page.setInputFiles('#file', {
      name: 'test.mid',
      mimeType: 'audio/midi',
      buffer: Buffer.from(m.toArray()),
    })
    await page.waitForFunction(
      () => document.querySelector('#tempo').value === '110',
    )
    assert.equal(await notes.count(), 8)
    assert.equal(await page.locator('#track option').count(), 2)
    const sustained = page.waitForEvent('download')
    await page.click('#export')
    const longWav = await fs.readFile(await (await sustained).path())
    for (let i = 4; i <= 6.25; i += 0.25) {
      const start = 44 + 2 * Math.round(22050 * i)
      assert.ok(longWav.subarray(start, start + 4410).some((x) => x))
    }
    await notes.first().click()
    await page.click('#scream')
    assert.deepEqual((await notes.allTextContents()).slice(0, 3), [
      'Scream',
      'Scream',
      'Ci',
    ])
    await page.click('#back')
    await page.setInputFiles('#file', {
      name: 'back.wav',
      mimeType: 'audio/wav',
      buffer: wav,
    })
    await page.waitForFunction(
      () => document.querySelector('#track').length === 3,
    )
    await page.click('#random')
    await page.click('#stop')
    assert.deepEqual(errors, [])
    console.log('Audio, MIDI, editing and export passed')
  } finally {
    await browser.close()
  }
}
run()
