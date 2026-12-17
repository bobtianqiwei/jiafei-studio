// main.js developed by Bob Tianqi Wei
import {
  createIcons,
  AudioLines,
  Mic,
  ChevronDown,
  Download,
  Upload,
  Shuffle,
  Play,
  Pause,
  Square,
  Repeat,
  Undo2,
  ZoomOut,
  ZoomIn,
  Plus,
  Volume2,
  Music2,
  Zap,
  RotateCcw,
  Dices,
  Piano,
  Cable,
} from 'lucide'
import {
  outputToNotesPoly,
  noteFramesToTime,
} from '@spotify/basic-pitch/esm/toMidi.js'
import { Midi } from '@tonejs/midi'
import { goldberg } from './goldberg.js'
import {
  rate,
  decode,
  bank,
  synth,
  sing,
  wav,
  slice,
  voiceIndex,
} from './audio.js'

const $ = (id) => document.getElementById(id)
const status = (s) => ($('status').textContent = s)
const icons = () =>
  createIcons({
    icons: {
      AudioLines,
      Mic,
      ChevronDown,
      Download,
      Upload,
      Shuffle,
      Play,
      Pause,
      Square,
      Repeat,
      Undo2,
      ZoomOut,
      ZoomIn,
      Plus,
      Volume2,
      Music2,
      Zap,
      RotateCcw,
      Dices,
      Piano,
      Cable,
    },
  })
icons()
const defaults =
  'Mei Ci Dou Xiang Zhuang Zuo Hen Jue Jiang Dan Shi Jian Mian Zi Ji Que Jiao Xie Tou Xiang Scream'.split(
    ' ',
  )
let labels = defaults,
  samples = synth('eioaaoueaaiiaiiuoioaa'.split(''))
let hasScream = true, screamSample
const syllableCount = () => labels.length - Number(hasScream)
function setVoice(list, data, name, scream = true) {
  silence()
  hasScream = scream
  // Keep the original attack, pitch and duration. Apply only linear gain.
  if (scream) {
    const sample = data.at(-1)
    screamSample = sample.x.map(v => v * 2.45 / sample.peak)
  }
  $('accentRow').hidden = !scream
  cursor = -1
  stop()
  labels = list
  samples = data
  $('source').textContent = name
  $('lyrics').value = labels.join(' ')
  $('syllable').replaceChildren(
    new Option('Auto', ''),
    ...labels.map((s, i) => new Option(s, i)),
  )
  for (const t of tracks) for (const n of t.notes) delete n.lyric
  history.length = 0
  draw()
}
function jiafei(x, index) {
  if (index) {
    const names = [],
      voice = []
    let frame = 44100
    for (const [name, length] of index) {
      const start = Math.round((frame * rate) / 44100)
      frame += length
      const end = Math.round((frame * rate) / 44100)
      if (end <= start || end > x.length + 1) throw Error('Invalid vocal cut')
      names.push(name)
      voice.push(slice(x.subarray(start, end)))
    }
    names.push('Scream')
    voice.push(slice(x.subarray(0.38 * rate, 0.98 * rate)))
    setVoice(names, voice, 'Ye Hua Xiang')
    status('Click to draw · Drag to move · Right-click to delete')
    return
  }
  // Support the older 20-syllable banks.

  const hasVocalStem = x.length === 10 * rate
  // The new bank starts with the original scream, then the verse from 31–40 s.
  const edges = hasVocalStem
    ? [
        1.31, 1.71, 2.015, 2.235, 2.535, 3.03, 3.59, 4.13, 4.66, 5.36, 5.85,
        6.018, 6.355, 6.59, 6.875, 7.45, 7.69, 7.975, 8.245, 8.54, 9.04, 9.62,
      ]
    : [
        1.31, 1.67, 1.97, 2.21, 2.75, 3.4, 4.21, 4.69, 5.06, 5.4, 5.86, 6.13,
        6.36, 6.57, 6.82, 7.04, 7.26, 7.47, 7.72, 8.02, 8.37, 9.08, 9.59, 10.28,
      ]
  const skip = hasVocalStem ? [0, 10] : [0, 6, 20, 21]
  const voice = bank(
    x.subarray(0, Math.round(rate * edges.at(-1))),
    edges.length,
    edges.slice(0, -1),
  ).filter((_, i) => !skip.includes(i))
  voice.push(...bank(x.slice(0.38 * rate, 0.98 * rate), 1))
  setVoice(defaults, voice, 'Ye Hua Xiang')
  status('Click to draw · Drag to move · Right-click to delete')
}
async function loadDefault() {
  try {
    const res = await fetch('./voice.wav')
    if (!res.ok) throw Error()
    const data = await res.arrayBuffer()
    const index = voiceIndex(data)
    jiafei(await decode(data), index)
  } catch {
    setVoice(defaults, synth('eioaaoueaaiiaiiuoioaa'.split('')), 'Synth voice')
    status('Synth preview · Load a vocal in Voice bank')
  }
}
$('voice').onclick = () => document.querySelector('dialog').showModal()
$('restore').onclick = () => {
  document.querySelector('dialog').close()
  loadDefault()
}
$('clip').onclick = () =>
  pick('audio/*', async (f) => {
    const list = $('lyrics').value.trim().split(/\s+/)
    if (!list[0]) throw Error('Enter syllables first')
    const data = await f.arrayBuffer()
    const index = voiceIndex(data)
    if (index) return jiafei(await decode(data), index)
    const digest = await crypto.subtle.digest('SHA-256', data.slice(0))
    const hash = Array.from(new Uint8Array(digest), (v) =>
      v.toString(16).padStart(2, '0'),
    ).join('')
    const x = await decode(data)
    if (
      hash ===
      '9681b40bb361fbd594c83aebaca397c8bd966fc8869d971c35ec8591161f6958'
    ) {
      jiafei(x)
      $('source').textContent = 'Ye Hua Xiang · Mix'
      return
    }
    if (
      f.name === 'voice.wav' &&
      (x.length === 10 * rate || Math.abs(x.length / rate - 14.535) < 0.1)
    )
      return jiafei(x)
    setVoice(list, bank(x, list.length), 'Custom vocal', false)
    status('Vocal loaded')
  })
const fx = {}
const settings = [
  ['robot', 'Robot pitch', 0, 100, 100, '%'],
  ['formant', 'Formant', -12, 12, 2, ' st'],
  ['repeat', 'Stutter', 0, 7, 0, '×'],
  ['vibrato', 'Vibrato', 0, 100, 0, '%'],
  ['drive', 'Distortion', 0, 100, 8, '%'],
]
const controls = []
for (const [id, title, min, max, value, unit] of settings) {
  const row = document.createElement('div')
  row.className = 'effect'
  row.innerHTML = '<span>' + title + '</span><output></output>'
  $('sliders').append(row)
  const span = id === 'vibrato' ? 4 : id === 'drive' ? 6 : 0
  const rail = document.createElement('div')
  rail.className = span ? 'dual' : 'single'
  row.append(rail)
  function slider(label) {
    const input = document.createElement('input')
    input.type = 'range'
    input.min = min
    input.max = max
    input.setAttribute('aria-label',label)
    input.onchange = refresh
    rail.append(input)
    return input
  }
  const low = slider(span ? title + ' minimum' : title)
  const high = span ? slider(title + ' maximum') : null
  function update() {
    fx[id] = +low.value
    low.style.setProperty('--v', (100 * (fx[id] - min)) / (max - min) + '%')
    if (high) {
      fx[id+'Max'] = +high.value
      rail.style.setProperty('--low',low.value+'%')
      rail.style.setProperty('--high',high.value+'%')
    }
    row.querySelector('output').textContent = high
      ? low.value + '–' + high.value + '%'
      : fx[id] + Number(id === 'repeat') + unit
  }
  low.oninput = () => {
    if (high && +low.value > +high.value) low.value = high.value
    update()
  }
  if (high) {
    rail.title = 'MIDI velocity 1–127 maps from the left handle to the right'
    high.oninput = () => {
      if (+high.value < +low.value) high.value = low.value
      update()
    }
  }
  controls.push(random => {
    low.value = random ? Math.round(min + Math.random() * (max-min-span)) : value
    if (high) high.value = +low.value + span
    update()
  })
}
function preset(random) {
  for (const reset of controls) reset(random)
  refresh()
}
for (const reset of controls) reset(false)
$('reset').onclick = () => preset(false)
$('random').onclick = () => {
  preset(true)
  if (!player) play()
}

let tracks = [],
  index = 0,
  selected,
  zoom = 78,
  demo = 0
const history = []
const track = () => tracks[index]
const vocal = (name, notes = []) => ({ name, notes, level: 0.8, mode: 0 })
const note = (t, p, d) => ({ t, p, d, seed: Math.random() })
const tempo = () => Math.min(250, Math.max(40, +$('tempo').value || 132))
const seconds = () => 60 / tempo()
function remember() {
  history.push({
    tracks: tracks.map((t) => ({
      ...t,
      notes: t.notes.map((n) => ({ ...n })),
    })),
    index,
    bpm: tempo(),
  })
  if (history.length > 30) history.shift()
}
$('undo').onclick = () => {
  if (!history.length) return
  stop()
  const state = history.pop()
  $('tempo').value = state.bpm
  tracks = state.tracks
  switchTo(state.index)
  refresh()
}
function demoSong() {
  if (tracks.length) {
    remember()
    stop()
  }
  const choice = demo++ % 4
  if (choice === 0) {
    // Keep the left hand intact under the right-hand ornaments.
    const notes = []
    const ornaments = new Map([[2707, [2955,-1]], [8210,[8490,-1]], [9907,[10866,1]], [18710,[18969,1]], [30181,[30441,-1]]])
    let until = 0
    for (const [tick,p,duration,velocity] of goldberg) {
      if (tick < until && p >= 66) continue
      const [end,trill] = ornaments.get(tick) ?? [tick + duration, 0]
      if (trill) until = end
      const n = {...note(tick/480,p,(end-tick)/480), trill, v: Math.sqrt(velocity/127)}
      if (trill) n.trillVibrato = 25
      notes.push(n)
    }
    tracks = [vocal('Goldberg Aria', notes)]
    $('tempo').value = 120
    switchTo(0)
    $('scroll').scrollTop = (high - notes[1].p - 3) * 22
    return
  }
  const melodies = [
    [
      64, 67, 69, 72, 71, 69, 67, 64, 62, 64, 67, 69, 67, 64, 62, 60, 64, 67,
      72, 74, 72, 69, 67, 64,
    ],
    [72, 72, 79, 79, 81, 81, 79, 77, 77, 76, 76, 74, 74, 72],
    [69, 72, 76, 75, 76, 72, 69, 67, 69, 72, 71, 67, 64, 67, 69, 69],
  ]
  const pitches = melodies[choice - 1]
  let t = 0
  const notes = pitches.map((p, i) => {
    const d =
      choice === 2
        ? i % 7 === 6
          ? 2
          : 1
        : [0.5, 0.5, 1, 0.5, 0.5, 1, 1, 1][i % 8]
    const n = note(t, p, d)
    t += d
    return n
  })
  tracks = [vocal('Jiafei', notes)]
  $('tempo').value = 132
  switchTo(0)
}
$('demo').onclick = demoSong
const prefs = {}
const fields = [...document.querySelectorAll('#prefs input, #threshold')]
function readSettings(reset = false) {
  for (const field of fields) {
    const key = 'jiafei.' + field.id
    const saved = reset ? null : localStorage.getItem(key)
    field.value = saved ?? field.defaultValue
    if (!field.value || !field.validity.valid) field.value = field.defaultValue
    prefs[field.id] = +field.value
    if (reset) localStorage.removeItem(key)
  }
  updateThreshold()
}
function updateThreshold() {
  const slider = $('threshold')
  prefs.threshold = +slider.value
  slider.style.setProperty('--cut', (100 * (prefs.threshold - 1) / 126) + '%')
  $('thresholdValue').textContent = '> ' + slider.value
}
$('threshold').oninput = updateThreshold
readSettings()
function setAccent(enabled) {
  $('accent').classList.toggle('on',enabled)
  $('accent').setAttribute('aria-pressed',enabled)
  $('threshold').disabled = !enabled
}
setAccent(localStorage.getItem('accent') === 'true')
$('accent').onclick = () => {
  setAccent($('threshold').disabled)
  localStorage.setItem('accent',!$('threshold').disabled)
  refresh()
}
$('preferences').onclick = () => $('prefs').showModal()
$('defaults').onclick = () => { readSettings(true); draw(); refresh() }
for (const field of fields) field.onchange = () => {
  if (!field.value || !field.validity.valid) field.value = prefs[field.id]
  prefs[field.id] = +field.value
  localStorage.setItem('jiafei.' + field.id,field.value)
  draw()
  refresh()
}
$('trill').onclick = () => {
  if (!selected) return
  remember()
  selected.trill = selected.trill ? 0 : 1
  draw()
  refresh()
  if (!player) preview(selected)
}
function dynamics(velocity) {
  const strength = (velocity - 1) / 126
  const at = id => fx[id] + (fx[id+'Max'] - fx[id]) * strength
  return {...fx, vibrato: at('vibrato'), drive: at('drive')}
}
function accentFor(velocity, syllable) {
  return hasScream && syllable !== labels.length-1 && velocity > prefs.threshold && $('accent').classList.contains('on')
}
function renderNote(n,accent=true) {
  if (hasScream && n.s === labels.length-1) return screamSample
  const velocity = Math.round((n.v??Math.SQRT1_2)**2*127)
  const effects = dynamics(velocity)
  if (n.trill && n.trillVibrato) {
    effects.vibrato = n.trill * n.trillVibrato
    effects.vibratoHz = prefs.trillHz
  } else if (n.trill) {
    Object.assign(effects,{trill:n.trill*prefs.interval,trillHz:prefs.trillHz})
  }
  const y = sing(samples[n.s],n.p,n.d*seconds(),effects)
  if (accent && accentFor(velocity,n.s)) {
    const combined = new Float32Array(Math.max(y.length, screamSample.length))
    combined.set(y)
    for (let i=0; i<screamSample.length; i++) combined[i] += screamSample[i]
    return combined
  }
  return y
}
function assign(t) {
  t.notes.sort((a, b) => a.t - b.t || b.p - a.p)
  let step = 0,
    previousEnd = 0
  for (let i = 0; i < t.notes.length; ) {
    const first = t.notes[i]
    let end = i + 1
    while (
      end < t.notes.length &&
      (t.notes[end].t - first.t) * seconds() <= prefs.rollMs / 1000 &&
      t.notes[end].t < first.t + first.d
    )
      end++
    const chord = t.notes.slice(i, end)
    if (
      t.mode === 1 &&
      i &&
      (first.t - previousEnd >= 0.5 ||
        Math.floor(first.t / 8) !== Math.floor(t.notes[i - 1].t / 8))
    )
      step = 0
    const auto =
      t.mode === 2
        ? Math.floor(first.seed * labels.length)
        : step % syllableCount()
    const lyric = chord.find((n) => n.lyric != null)?.lyric ?? auto
    previousEnd = 0
    for (const n of chord) {
      n.s = lyric
      n.group = i
      previousEnd = Math.max(previousEnd, n.t + n.d)
    }
    step++
    i = end
  }
}
function switchTo(i) {
  index = i
  selected = null
  $('track').replaceChildren(...tracks.map((t, i) => new Option(t.name, i)))
  $('track').value = i
  $('mapping').selectedIndex = track().mode
  $('mapping').disabled = !!track().audio
  $('gain').value = track().level * 100
  $('gain').oninput()
  $('mute').classList.toggle('on', !!track().mute)
  draw()
  $('scroll').scrollLeft = 0
  const pitches = track().notes.map((n) => n.p)
  $('scroll').scrollTop =
    (high -
      (pitches.length ? pitches.reduce((a, b) => a + b) / pitches.length : 66) -
      5) *
    22
}
$('track').onchange = (e) => switchTo(+e.target.value)
$('remove').onclick = () => {
  remember()
  tracks.splice(index, 1)
  if (!tracks.length) tracks.push(vocal('Jiafei'))
  switchTo(Math.max(0, index - 1))
  refresh()
}
$('add').onclick = () => {
  remember()
  switchTo(tracks.push(vocal('Voice ' + (tracks.length + 1))) - 1)
}
$('gain').oninput = () => {
  track().level = $('gain').value / 100
  $('gain').style.setProperty('--v', $('gain').value + '%')
}
$('gain').onchange = refresh
$('mute').onclick = () => {
  track().mute = !track().mute
  $('mute').classList.toggle('on', track().mute)
  refresh()
}
$('mapping').onchange = (e) => {
  remember()
  track().mode = e.target.selectedIndex
  draw()
  refresh()
}
$('scream').onclick = () => {
  if (!selected) {
    status('Select a note, then click Scream to change its sound.')
    return
  }
  $('syllable').value = labels.length - 1
  $('syllable').dispatchEvent(new Event('change'))
}
$('syllable').onchange = (e) => {
  if (!selected) return
  remember()
  for (const n of track().notes) {
    if (n.group !== selected.group) continue
    if (e.target.value === '') delete n.lyric
    else n.lyric = +e.target.value
  }
  draw()
  refresh()
  preview(selected)
}
$('tempo').onchange = () => {
  $('tempo').value = tempo()
  draw()
  refresh()
}
$('minus').onclick = () => {
  zoom = Math.max(24, zoom - 18)
  draw()
}
$('plus').onclick = () => {
  zoom = Math.min(180, zoom + 18)
  draw()
}
const high = 108,
  low = 21
const names = 'C C# D D# E F F# G G# A A# B'.split(' ')
const roll = $('roll')
function length() {
  let beats = 0
  for (const t of tracks) {
    if (t.audio) beats = Math.max(beats, t.audio.length / rate / seconds())
    for (const n of t.notes) beats = Math.max(beats, n.t + n.d)
  }
  return Math.max(1, Math.ceil(beats * 1000) / 1000)
}
function draw() {
  const t = track()
  assign(t)
  $('trill').disabled = !selected
  $('trill').classList.toggle('on',!!selected?.trill)
  $('trill').setAttribute('aria-pressed',!!selected?.trill)
  $('syllable').disabled = !selected
  $('syllable').value = selected?.lyric ?? ''
  $('scream').hidden = !hasScream || !!t.audio
  $('scream').classList.toggle('on', selected?.s === labels.length - 1)
  if (length() * seconds() > 900) status('Maximum render length is 15 minutes')
  const bars = Math.max(6, Math.ceil(length() / 4) + 1)
  roll.style.width = 54 + bars * 4 * zoom + 'px'
  roll.style.setProperty('--beat', zoom + 'px')
  let html = '<div class="ruler"><b>BAR</b>'
  for (let i = 1; i <= bars; i++)
    html += '<span style="width:' + zoom * 4 + 'px">' + i + '</span>'
  html += '</div>'
  for (let p = high; p >= low; p--) {
    const name = names[p % 12]
    html +=
      '<div class="row ' +
      (name.includes('#') ? 'black' : '') +
      '"><b data-p="' +
      p +
      '">' +
      name +
      (Math.floor(p / 12) - 1) +
      '</b></div>'
  }
  roll.innerHTML = html + '<div id="head"></div>'
  for (const n of t.notes) {
    const el = document.createElement('div')
    el.className = 'note' + (n === selected ? ' active' : '')
    if (n.trill) el.classList.add('trilled')
    el.note = n
    el.textContent = labels[n.s]
    el.append(document.createElement('i'))
    position(el, n)
    roll.append(el)
  }
  if (t.audio) {
    const c = document.createElement('canvas')
    c.width = Math.min(
      8000,
      Math.round((t.audio.length / rate / seconds()) * zoom),
    )
    c.height = 140
    c.style.cssText =
      'position:absolute;top:' +
      (high - 68) * 22 +
      'px;left:54px;width:' +
      (t.audio.length / rate / seconds()) * zoom +
      'px'
    const g = c.getContext('2d')
    g.fillStyle = '#ec3892'
    for (let i = 0; i < c.width; i++) {
      let a = 0
      for (
        let j = Math.floor((i * t.audio.length) / c.width);
        j < ((i + 1) * t.audio.length) / c.width;
        j += 5
      )
        a = Math.max(a, Math.abs(t.audio[j]))
      g.fillRect(i, 70 - a * 70, 1, 140 * a)
    }
    roll.append(c)
  }
  clock()
}
function position(el, n) {
  el.style.cssText =
    'left:' +
    (54 + n.t * zoom) +
    'px;top:' +
    (high - n.p + 1) * 22 +
    'px;width:' +
    Math.max(7, n.d * zoom - 1) +
    'px'
}
function erase(n) {
  if (!n) return
  remember()
  track().notes.splice(track().notes.indexOf(n), 1)
  selected = null
  draw()
  refresh()
}
roll.oncontextmenu = (e) => {
  e.preventDefault()
  erase(e.target.closest('.note')?.note)
}
roll.onpointerdown = (e) => {
  if (e.button !== 0) return
  const rect = roll.getBoundingClientRect()
  const beat = Math.max(
    0,
    Math.round(((e.clientX - rect.left - 54) / zoom) * 4) / 4,
  )
  if (e.target.closest('.ruler')) {
    seek(beat * seconds())
    return
  }
  if (e.target.dataset.p) {
    press(e, +e.target.dataset.p)
    return
  }
  if (track().audio) return
  remember()
  const el = e.target.closest('.note')
  const pitch = high + 1 - Math.floor((e.clientY - rect.top) / 22)
  selected = el?.note || note(beat, Math.max(low, Math.min(high, pitch)), 0.5)
  if (!el) track().notes.push(selected)
  const { p, t, d } = selected
  roll.setPointerCapture(e.pointerId)
  roll.onpointermove = (ev) => {
    const dx = Math.round(((ev.clientX - e.clientX) * 4) / zoom) / 4
    if (!el || e.target.tagName === 'I') selected.d = Math.max(0.25, d + dx)
    else {
      selected.t = Math.max(0, t + dx)
      selected.p = Math.min(
        high,
        Math.max(low, p - Math.round((ev.clientY - e.clientY) / 22)),
      )
    }
    if (el) position(el, selected)
  }
  roll.onpointerup = roll.onpointercancel = () => {
    roll.onpointermove = roll.onpointerup = roll.onpointercancel = null
    draw()
    refresh()
    if (!player) preview(selected)
  }
}

let ctx,
  player,
  offset = 0,
  started = 0,
  loop = true
// Some browsers require a page gesture before accepting audio from a MIDI device.
function unlockAudio() {
  ctx ??= new AudioContext()
  ctx.resume()
  if (midiAccess?.inputs.size) $('midi').textContent = 'MIDI connected'
  window.removeEventListener('pointerdown', unlockAudio)
  window.removeEventListener('keydown', unlockAudio)
}
function sound(x, gain = 1) {
  ctx ??= new AudioContext()
  ctx.resume()
  const src = ctx.createBufferSource(),
    volume = ctx.createGain()
  src.buffer = ctx.createBuffer(1, x.length, rate)
  src.buffer.copyToChannel(x, 0)
  volume.gain.value = gain
  src.connect(volume).connect(ctx.destination)
  src.release = () => {
    const now = ctx.currentTime
    if (ctx.state !== 'running') {
      src.disconnect()
      src.stop()
      return
    }
    volume.gain.setValueAtTime(gain, now)
    volume.gain.linearRampToValueAtTime(0, now + prefs.releaseMs / 1000)
    src.stop(now + prefs.releaseMs / 1000)
  }
  return src
}
let audition
function preview(n) {
  audition?.release()
  const src = sound(renderNote(n), hasScream && (n.s === labels.length-1 || !$('threshold').disabled) ? 0.35 : 0.75)
  audition = src
  src.onended = () => {
    if (audition === src) audition = null
  }
  src.start()
}
const active = new Map()
const liveChord = new Set()
let accented = false

let cursor = -1,
  onset = -Infinity
function release(id) {
  const voice = active.get(id)
  if (!voice) return
  active.delete(id)
  if (![...active.values()].some(other => other.key === voice.key))
    voice.key?.classList.remove('held')
  voice.release()
}
const accents = new Map()
function silence(prefix = '') {
  for (const [src,id] of accents) if (id.startsWith(prefix)) src.release()
  for (const id of active.keys()) if (id.startsWith(prefix)) release(id)
  if (!prefix) {
    audition?.release()
    audition = null
  }
}
function live(id, p, v = 1, now = performance.now()) {
  release(id)
  if (!active.size || now - onset > prefs.liveMs || liveChord.has(p)) {
    liveChord.clear()
    accented = false
    cursor = (cursor + 1) % syllableCount()
    onset = now
  }
  liveChord.add(p)
  const s = cursor
  const loop = {}
  const velocity = id.startsWith('midi:') ? Math.round(v*127) : 64
  const gain = hasScream && !$('threshold').disabled ? v * 0.35 : v
  const src = sound(sing(samples[s], p, 0.55, dynamics(velocity), loop), gain)
  if (!accented && accentFor(velocity,s)) {
    accented = true
    const accent = sound(screamSample, gain)
    accents.set(accent,id)
    accent.onended = () => accents.delete(accent)
    accent.start()
  }
  src.loop = true
  src.loopStart = loop.loopStart
  src.loopEnd = loop.loopEnd
  active.set(id, src)
  src.start()
  const key = $('keys').querySelector('[data-p="' + p + '"]')
  key?.classList.add('held')
  src.key = key

}
function press(e, pitch) {
  e.target.setPointerCapture(e.pointerId)
  live('pointer:' + e.pointerId, pitch, 1, e.timeStamp)
}
window.onpointerup =
  window.onpointercancel =
  window.onlostpointercapture =
    (e) => release('pointer:' + e.pointerId)
window.onkeyup = (e) => release(e.code)
window.onblur = () => silence()
function mix() {
  const duration = length() * seconds()
  if (duration > 900) throw Error('Maximum render length is 15 minutes')
  let frames = Math.ceil(duration * rate)
  const x = new Float32Array(frames + (hasScream ? screamSample.length : 0))
  for (const t of tracks) {
    if (t.mute) continue
    assign(t)
    if (t.audio) {
      for (let i = 0; i < t.audio.length; i++) x[i] += t.audio[i] * t.level
    }
    let lastAccent = -1
    for (const [i,n] of t.notes.entries()) {
      const start = Math.round(n.t * seconds() * rate)
      const accent = lastAccent !== n.group && accentFor(Math.round((n.v??Math.SQRT1_2)**2*127),n.s)
      if (accent) lastAccent = n.group
      if (hasScream && n.s === labels.length-1 && n.group !== i) continue
      const y = renderNote(n,accent)
      frames = Math.max(frames,start+y.length)
      for (let i = 0; i < y.length; i++)
        x[start + i] += y[i] * t.level * (n.v ?? 1)
    }
  }
  let peak = 1
  for (const a of x) peak = Math.max(peak, Math.abs(a))
  for (let i = 0; i < x.length; i++) x[i] /= peak
  return x.subarray(0,frames)
}
function now() {
  return player ? (ctx.currentTime - started) % player.buffer.duration : offset
}
function clock() {
  const s = now(),
    pad = (v) => String(Math.floor(v)).padStart(2, '0')
  document.querySelector('time').textContent =
    pad(s / 60) + ':' + pad(s % 60) + '.' + (Math.floor(s * 10) % 10)
  const left = (s / seconds()) * zoom
  $('head').style.left = 54 + left + 'px'
  const box = $('scroll')
  if (
    player &&
    (left < box.scrollLeft || left > box.scrollLeft + box.clientWidth - 65)
  )
    box.scrollLeft = left
}
let animation
function animate() {
  cancelAnimationFrame(animation)
  if (player) {
    clock()
    animation = requestAnimationFrame(animate)
  }
}
function stop(s = 0) {
  if (player) {
    player.onended = null
    player.stop()
    player = null
  }
  offset = s
  $('play').innerHTML = '<i data-lucide="play"></i>'
  icons()
  clock()
}
function play() {
  try {
    audition?.release()
    audition = null
    player = sound(mix())
    player.loop = loop
    player.onended = () => stop()
    offset %= player.buffer.duration
    started = ctx.currentTime - offset
    player.start(0, offset)
    $('play').innerHTML = '<i data-lucide="pause"></i>'
    icons()
    animate()
  } catch (e) {
    status(e.message)
  }
}
function seek(s) {
  const running = !!player
  stop(s)
  if (running) play()
}
function refresh() {
  if (player) seek(now())
}
$('play').onclick = () => (player ? stop(now()) : play())
$('stop').onclick = () => {
  silence()
  stop()
  $('scroll').scrollLeft = 0
}
$('loop').onclick = () => {
  loop = !loop
  $('loop').classList.toggle('on', loop)
  if (player) player.loop = loop
}
$('export').onclick = () => {
  try {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(wav(mix()))
    a.download = 'Jiafei Studio.wav'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 30000)
  } catch (e) {
    status(e.message)
  }
}
let octave = 4
const shortcuts = 'awsedftgyhujkolp'
function keys() {
  const count = innerWidth < 650 ? 9 : 17
  $('keys').replaceChildren()
  for (let i = 0, w = 0; w < count; i++) {
    const p = 12 * (octave + 1) + i,
      b = document.createElement('button')
    b.dataset.p = p
    b.textContent = shortcuts[i]?.toUpperCase() || ''
    if (names[p % 12].includes('#')) {
      b.className = 'sharp'
      b.style.left = ((w - 0.32) * 100) / count + '%'
      b.style.width = 64 / count + '%'
    } else w++
    b.onpointerdown = (e) => press(e, p)
    $('keys').append(b)
  }
  $('oct').textContent = 'Octave ' + octave
}
$('down').onclick = () => {
  octave = Math.max(1, octave - 1)
  keys()
}
$('up').onclick = () => {
  octave = Math.min(6, octave + 1)
  keys()
}
window.onresize = keys
window.onkeydown = (e) => {
  if (
    e.repeat ||
    e.metaKey ||
    e.ctrlKey ||
    e.altKey ||
    e.target.matches('input,select') ||
    document.querySelector('dialog[open]')
  )
    return
  if (e.code === 'Space') {
    e.preventDefault()
    $('play').click()
  }
  if (['Backspace', 'Delete'].includes(e.key)) erase(selected)
  if (shortcuts.includes(e.key))
    live(e.code, 12 * (octave + 1) + shortcuts.indexOf(e.key), 1, e.timeStamp)
}
let midiAccess
async function connectMidi(automatic = false) {
  if ($('midi').disabled) return
  $('midi').disabled = true
  try {
    if (!automatic) {
      ctx ??= new AudioContext()
      await ctx.resume()
    }
    const access = (midiAccess ??= await navigator.requestMIDIAccess())
    const connect = (event) => {
      if (event?.port?.type === 'input' && event.port.state === 'disconnected')
        silence('midi:' + event.port.id + ':')
      $('midi').textContent = access.inputs.size
        ? 'MIDI connected'
        : 'Waiting for MIDI'
      for (const input of access.inputs.values())
        input.onmidimessage = ({ data: [cmd, p, v], timeStamp }) => {
          const channel = `midi:${input.id}:${cmd & 15}:`
          const type = cmd & 240
          if (type === 144 && v) {
            live(channel + p, p, v / 127, timeStamp)
            if (ctx.state !== 'running') $('midi').textContent = 'Enable sound'
          }
          else if (type === 128 || type === 144) release(channel + p)
          else if (type === 176 && (p === 120 || p === 123)) silence(channel)
        }
    }
    if (automatic) {
      window.addEventListener('pointerdown', unlockAudio)
      window.addEventListener('keydown', unlockAudio)
    }
    access.onstatechange = connect
    connect()
  } catch {
    if (!automatic) status('MIDI unavailable · Check browser permissions')
  } finally {
    $('midi').disabled = false
  }
}
$('midi').onclick = () => connectMidi()
if (navigator.requestMIDIAccess) connectMidi(true)

function pick(accept, callback) {
  const input = $('file')
  input.value = ''
  input.accept = accept
  input.onchange = async () => {
    const f = input.files[0]
    if (!f) return
    document.querySelector('dialog').close()
    try {
      await callback(f)
    } catch (e) {
      status(e.message || 'Unable to read file')
      console.error(e)
    }
  }
  input.click()
}
$('back').onclick = () =>
  pick('audio/*', async (f) => {
    const audio = await decode(await f.arrayBuffer())
    if (audio.length > 900 * rate) throw Error('Maximum length is 15 minutes')
    remember()
    tracks.push({ ...vocal(f.name), audio, level: 0.45 })
    switchTo(index)
    refresh()
    status('Backing added · Select it in Tracks to mix')
  })
async function transcribe(audio) {
  const worker = new Worker(new URL('./pitch.js', import.meta.url), {
    type: 'module',
  })
  const { frames, onsets } = await new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => {
      if (data.error) reject(Error(data.error))
      else if (data.frames) resolve(data)
      else status('Finding melody · ' + Math.round(data.progress * 100) + '%')
    }
    worker.onerror = (e) => reject(Error(e.message))
    worker.postMessage({
      audio,
      url: new URL('./model/model.json', document.baseURI).href,
    })
  }).finally(() => worker.terminate())
  const candidates = noteFramesToTime(
    outputToNotesPoly(frames, onsets, 0.45, 0.3, 8, true, 1100, 130),
  )
  candidates.sort((a, b) => a.startTimeSeconds - b.startTimeSeconds)
  const melody = []
  for (const c of candidates) {
    const n = note(
      Math.max(0, c.startTimeSeconds * 2),
      c.pitchMidi,
      c.durationSeconds * 2,
    )
    n.v = c.amplitude
    const prev = melody.at(-1)
    if (prev && n.t - prev.t < 0.23) {
      if (n.v <= prev.v) continue
      melody.pop()
    }
    if (melody.length)
      melody.at(-1).d = Math.min(melody.at(-1).d, n.t - melody.at(-1).t)
    melody.push(n)
  }
  for (const n of melody) delete n.v
  return melody
}
$('import').onclick = () =>
  pick('.mid,.midi,audio/*', async (f) => {
    stop()
    status('Reading ' + f.name)
    const data = await f.arrayBuffer()
    let next,
      bpm = 120
    if (new DataView(data).getUint32(0) === 0x4d546864) {
      const midi = new Midi(data)
      bpm = Math.max(
        40,
        Math.min(250, Math.round(midi.header.tempos[0]?.bpm || 120)),
      )
      next = midi.tracks
        .filter((t) => !t.instrument.percussion && t.notes.length)
        .map((t, i) =>
          vocal(
            t.name || 'Voice ' + (i + 1),
            t.notes
              .filter((n) => n.duration > 0)
              .map((n) => ({
                ...note(
                  (n.time * bpm) / 60,
                  Math.max(low, Math.min(high, n.midi)),
                  (n.duration * bpm) / 60,
                ),
                v: Math.sqrt(n.velocity),
              })),
          ),
        )
      next = next.filter((t) => t.notes.length)
      next.sort((a, b) => average(b) - average(a))
      function average(t) {
        return t.notes.reduce((sum, n) => sum + n.p, 0) / t.notes.length
      }
      next.forEach((t, i) => (t.mute = i > 0))
    } else {
      const audio = await decode(data)
      if (audio.length > 900 * rate) throw Error('Maximum length is 15 minutes')
      status('Loading Basic Pitch…')
      next = [
        vocal('Melody', await transcribe(audio)),
        { ...vocal('Original'), audio, level: 0.3, mute: true },
      ]
    }
    if (next.some((t) => t.notes.some((n) => ((n.t + n.d) * 60) / bpm > 900)))
      throw Error('Maximum length is 15 minutes')
    if (!next[0]?.notes.length) throw Error('No melody detected')
    remember()
    tracks = next
    $('tempo').value = bpm
    switchTo(0)
    status(next[0].notes.length + ' notes · Other tracks start muted')
  })
keys()
demoSong()
loadDefault()
