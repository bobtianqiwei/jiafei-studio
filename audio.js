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
  const levels = []
  let sustain = 0,
    best = -1
  for (let i = 0; i < lags.length; i++) {
    const start = i * 220
    let energy = 0
    for (let j = start; j < start + 220 && j < x.length; j++)
      energy += x[j] ** 2
    levels.push(Math.sqrt(energy / 220))
    const weight = 1 - Math.abs(start / x.length - 0.7)
    const score = energy * weight ** 3 * (lags[i] ? 1 : 0.05)
    if (score > best) {
      best = score
      sustain = Math.min(start + 110, x.length - 1)
    }
  }
  return { x, base, marks, lags, peak, sustain, levels }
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

// Preserve the edges of a short syllable and hold only its voiced center.
function sourceTime(i, length, normal, sample) {
  const { x, sustain } = sample
  if (normal === x.length)
    return Math.max(i - (length - normal), Math.min(i, sustain))
  const edge = Math.min(0.09 * rate, x.length * 0.2)
  const edgeTime = Math.min(edge, normal * 0.32)
  const holdAt = sustain < edge ? sustain * edgeTime / edge
    : sustain > x.length - edge ? normal - (x.length - sustain) * edgeTime / edge
    : edgeTime + (sustain - edge) * (normal - 2 * edgeTime) / (x.length - 2 * edge)
  i = Math.max(i - (length - normal), Math.min(i, holdAt))
  if (i < edgeTime) return i * edge / edgeTime
  if (i > normal - edgeTime) return x.length - (normal - i) * edge / edgeTime
  return edge + (i - edgeTime) * (x.length - 2 * edge) / (normal - 2 * edgeTime)
}

// Overlap unpitched grains on their own clock so sibilants never follow the MIDI pitch.
// Randomizing vowel phase supplies the missing formant detail between sparse harmonics.
function articulation(out, sample, normal, speed, detail) {
  const { x, lags, base } = sample
  const hop = 88
  let seed = 12345
  for (let i = 0; i < out.length + hop; i += hop) {
    const pos = sourceTime(Math.min(i, out.length - 1), out.length, normal, sample)
    const lag = lags[Math.floor(pos / 220)]
    if (lag && !detail) continue
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const center = lag ? pos + (seed / 4294967296 - 0.5) * base : pos
    const gain = lag ? detail : 1
    for (let j = -hop; j < hop; j++) {
      if (i + j < 0 || i + j >= out.length) continue
      const src = center + j * (lag ? speed : 1)
      const n = Math.floor(src), f = src - n
      const v = (x[n] || 0) * (1 - f) + (x[n + 1] || 0) * f
      out[i + j] += gain * v * (0.5 + 0.5 * Math.cos(Math.PI * j / hop))
    }
  }
}

export function sing(sample, pitch, seconds, fx, loop = null) {
  const { x, base, marks, lags, peak, sustain, levels } = sample
  const frames = Math.max(1, Math.round(seconds * rate))
  const out = new Float32Array(frames + (loop ? rate * 1.2 : 0))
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
    const ratio = hz(pitch) * base / (rate * speed)
    const distance = Math.abs(Math.log2(ratio))
    const outside = Math.min(1, Math.max(0, (distance - 0.4) / 1.2))
    const detail = outside * (ratio > 1 ? 0.72 : 0.49)
    articulation(out.subarray(start, start + length), sample, normal, speed, detail)
    let m = 0
    for (let i = 0; i < length; ) {
      const pos = sourceTime(i, length, normal, sample)
      // Align both loop boundaries to pitch pulses inside the sustained vowel.
      if (held && i >= normal + 0.025 * rate) {
        const t = (start + Math.round(i)) / rate
        loop.loopStart ??= t
        if (t >= loop.loopStart + 4 / 7) loop.loopEnd ??= t
      }
      while (m + 1 < marks.length && marks[m + 1].center < pos) m++
      const { center, lag } = marks[m]
      const voiced = lags[Math.floor(pos / 220)]
      const bend = fx.vibrato * 0.045 * Math.sin((tau * (fx.vibratoHz ?? 7) * i) / rate)
      const trill = fx.trill && Math.floor(2 * fx.trillHz * i / rate) % 2 ? fx.trill : 0
      const step =
        (rate / hz(pitch + bend + trill)) * (base / lag) ** (fx.robot / 100 - 1)
      if (voiced) {
        // Pulse spacing sets F0. The width of the source grain sets the vocal tract resonances.
        const width = lag / speed
        const radius = Math.ceil(Math.max(width, step))
        const gain = Math.min(1.75, step / width) * (1 - outside * 0.34)
        const root = 0.5 * outside * (levels[Math.floor(pos / 220)] || 0)
        const origin = Math.round(i)
        for (let j = -radius; j <= radius; j++) {
          const dest = origin + j
          if (dest < 0 || dest >= length) continue
          const offset = dest - i
          let value = 0
          if (Math.abs(offset) < width) {
            const src = center + offset * speed
            const n = Math.floor(src), f = src - n
            const v = (x[n] || 0) * (1 - f) + (x[n + 1] || 0) * f
            value = gain * v * (0.5 + 0.5 * Math.cos(Math.PI * offset / width))
          }
          // Reinforce the fundamental at the extremes using the syllable's own amplitude.
          if (root && Math.abs(offset) < step) {
            const phase = Math.PI * offset / step
            value += root * Math.cos(2 * phase) * (0.5 + 0.5 * Math.cos(phase))
          }
          out[start + dest] += value
        }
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
  if (loop) {
    const a = Math.round(loop.loopStart * rate)
    const b = Math.round(loop.loopEnd * rate)
    const fade = Math.min(a, 440)
    for (let i = 0; i < fade; i++) {
      const w = i / fade
      out[b - fade + i] = out[b - fade + i] * (1 - w) + out[a - fade + i] * w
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
