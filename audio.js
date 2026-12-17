// audio.js developed by Bob Tianqi Wei
export const rate = 22050
export const hz = (p) => 440 * 2 ** ((p - 69) / 12)
const tau = Math.PI * 2

export async function decode(data) {
  const ctx = new OfflineAudioContext(1, 1, rate)
  const b = await ctx.decodeAudioData(data)
  const x = new Float32Array(b.length)
  for (let c = 0; c < b.numberOfChannels; c++) {
    const a = b.getChannelData(c)
    for (let i = 0; i < x.length; i++) x[i] += a[i] / b.numberOfChannels
  }
  return x
}

// Read the optional syllable index before decodeAudioData detaches the buffer.
export function voiceIndex(buffer) {
  const view = new DataView(buffer)
  if (view.byteLength < 12 || view.getUint32(0) !== 0x52494646) return
  for (let i = 12; i + 8 <= buffer.byteLength; ) {
    const size = view.getUint32(i + 4, true)
    if (view.getUint32(i) === 0x6a73796c) {
      const bytes = new Uint8Array(buffer, i + 8, size)
      return JSON.parse(new TextDecoder().decode(bytes))
    }
    i += 8 + size + (size % 2)
  }
}

// Normalized autocorrelation with a small preference for the shortest matching period.
function period(x, i) {
  let best = 0.52,
    lag = 0
  for (let k = 29; k < 200; k++) {
    let aa = 0,
      ab = 0,
      bb = 0
    for (let j = i - 180; j < i + 180; j += 2) {
      const a = x[j] || 0,
        b = x[j + k] || 0
      aa += a * a
      ab += a * b
      bb += b * b
    }
    const score = (2 * ab) / (aa + bb + 0.0001) - k * 0.0006
    if (score > best) {
      best = score
      lag = k
    }
  }
  return lag
}

export function slice(x) {
  const lags = [],
    marks = []
  let peak = 0.01
  for (let i = 0; i < x.length; i += 220) lags.push(period(x, i))
  for (const v of x) peak = Math.max(peak, Math.abs(v))
  const voiced = lags.filter(Boolean).sort((a, b) => a - b)
  const base = voiced[voiced.length >> 1] || 60
  for (let i = 0; i < x.length; ) {
    const lag = lags[Math.floor(i / 220)] || base
    let center = i
    for (let j = i - Math.floor(lag * 0.2); j < i + lag * 0.2; j++)
      if (x[j] > x[center]) center = j
    marks.push({ center, lag })
    i = center + lag
  }
  // Favor strong voiced frames late in the vowel, before the final consonant.
  let sustain = 0,
    best = -1
  for (let i = 0; i < lags.length; i++) {
    const start = i * 220
    let energy = 0
    for (let j = start; j < start + 220 && j < x.length; j++)
      energy += x[j] ** 2
    const weight = 1 - Math.abs(start / x.length - 0.7)
    const score = energy * weight ** 3 * (lags[i] ? 1 : 0.05)
    if (score > best) {
      best = score
      sustain = Math.min(start + 110, x.length - 1)
    }
  }
  return { x, base, marks, lags, peak, sustain }
}

export function bank(x, count, cuts) {
  if (x.length < 500 * count) throw Error('Recording too short')
  const edges = [0]
  for (let i = 1; i < count; i++) {
    let pos = Math.floor((x.length * i) / count),
      best = Infinity
    const span = Math.floor((x.length / count) * 0.38)
    for (let j = pos - span; j < pos + span; j += 80) {
      let energy = 0
      for (let k = j - 150; k < j + 150; k++) energy += x[k] ** 2
      if (energy < best) {
        best = energy
        edges[i] = j
      }
    }
    if (cuts) edges[i] = Math.round(cuts[i - 1] * rate)
  }
  edges.push(x.length)
  return edges.slice(1).map((end, i) => slice(x.subarray(edges[i], end)))
}

// Original vowel synthesizer for projects without a recorded voice.
export function synth(vowels) {
  return vowels.map((v) => {
    const formants = {
      a: [850, 1350, 2900],
      i: [300, 2400, 3200],
      u: [350, 950, 2400],
      e: [550, 1800, 2600],
      o: [500, 950, 2800],
    }[v] || [700, 1400, 2800]
    const x = new Float32Array(7200)
    for (let i = 0; i < x.length; i++) {
      const t = i / rate
      for (let k = 1; k < 24; k++) {
        const f = k * 315
        x[i] +=
          Math.sin(tau * t * f) *
          (0.45 / k +
            formants.reduce(
              (s, h) => s + Math.exp(-(((f - h) / 225) ** 2)),
              0,
            ) /
              Math.sqrt(k))
      }
      x[i] *= Math.min(1, i / 450, (x.length - i) / 1700)
    }
    return slice(x)
  })
}

// Pitch synchronous overlap-add. Grain spacing controls pitch, read speed controls formants.
export function sing(sample, pitch, seconds, fx, loop = null) {
  const { x, base, marks, lags, peak, sustain } = sample
  const frames = Math.max(1, Math.round(seconds * rate))
  const out = new Float32Array(frames + (loop ? rate * 0.7 : 0))
  const speed = 2 ** (fx.formant / 12),
    drive = 1 + fx.drive / 10
  const repeats = Math.min(
    1 + fx.repeat,
    Math.max(1, Math.floor(seconds / 0.063)),
  )
  const size = Math.floor(frames / repeats)
  for (let r = 0; r < repeats; r++) {
    const start = r * size
    const held = loop && r === repeats - 1
    const length = held ? out.length - start : size
    // Play the attack once, repeat a vowel grain, then resume the original ending.
    const normal = Math.min(size, x.length)
    const holdAt = (sustain * normal) / x.length
    // Give consonants and vowel transitions more time when compressing long syllables.
    const edge = Math.min(0.09 * rate, x.length * 0.2)
    const edgeTime = Math.min(edge, normal * 0.32)
    let m = 0
    for (let i = 0; i < length; ) {
      const time = Math.max(i - (length - normal), Math.min(i, holdAt))
      let pos = (time * x.length) / normal
      if (x.length > normal) {
        if (time < edgeTime) pos = time * edge / edgeTime
        else if (time > normal - edgeTime) pos = x.length - (normal - time) * edge / edgeTime
        else pos = edge + (time - edgeTime) * (x.length - 2 * edge) / (normal - 2 * edgeTime)
      }
      // Align both loop boundaries to pitch pulses inside the sustained vowel.
      if (held && i >= holdAt + 0.04 * rate) {
        const t = (start + Math.round(i)) / rate
        loop.loopStart ??= t
        if (t >= loop.loopStart + 4 / 7) loop.loopEnd ??= t
      }
      while (m + 1 < marks.length && marks[m + 1].center < pos) m++
      const { center, lag } = marks[m]
      const voiced = lags[Math.floor(pos / 220)]
      const bend = fx.vibrato * 0.045 * Math.sin((tau * 7 * i) / rate)
      const trill = fx.trill && Math.floor(2 * fx.trillHz * i / rate) % 2 ? fx.trill : 0
      const step =
        (rate / hz(pitch + bend + trill)) * (base / lag) ** (fx.robot / 100 - 1)
      // Limit each grain to roughly one source cycle at extreme transpositions.
      const ratio = lag / step
      const readSpeed = Math.max(ratio * 0.8, Math.min(speed, ratio * 1.35))
      const width = Math.ceil(Math.max(step, lag / readSpeed))
      const origin = Math.round(i)
      for (let j = -width; j <= width; j++) {
        const dest = origin + j
        if (dest < 0 || dest >= length) continue
        const offset = dest - i
        const src = voiced ? center + offset * readSpeed : pos + offset
        const n = Math.floor(src),
          frac = src - n
        const v = (x[n] || 0) * (1 - frac) + (x[n + 1] || 0) * frac
        out[start + dest] +=
          (v * (0.5 + 0.5 * Math.cos((Math.PI * offset) / width)) * step) / width
      }
      i += step
    }
    for (let i = 0; i < length; i++) {
      const j = start + i
      out[j] =
        0.78 *
        Math.tanh((out[j] * drive) / peak) *
        Math.min(1, i / 95, (length - i) / 220)
    }
  }
  return out
}

export function wav(x) {
  const bytes = new ArrayBuffer(44 + x.length * 2),
    view = new DataView(bytes)
  const tag = (i, s) =>
    [...s].forEach((c, j) => view.setUint8(i + j, c.charCodeAt(0)))
  tag(0, 'RIFF')
  tag(8, 'WAVEfmt ')
  tag(36, 'data')
  for (const [i, v] of [
    [4, bytes.byteLength - 8],
    [16, 16],
    [24, rate],
    [28, rate * 2],
    [40, x.length * 2],
  ])
    view.setUint32(i, v, true)
  for (const [i, v] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    view.setUint16(i, v, true)
  x.forEach((v, i) =>
    view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v)) * 32767, true),
  )
  return new Blob([bytes], { type: 'audio/wav' })
}
