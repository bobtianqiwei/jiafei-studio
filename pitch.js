// pitch.js developed by Bob Tianqi Wei
import { BasicPitch } from '@spotify/basic-pitch/esm/inference.js'

self.onmessage = async ({ data }) => {
  try {
    // TensorFlow.js checks window directly when polling WebGL fences.
    self.window = null
    const model = new BasicPitch(data.url)
    const frames = [],
      onsets = []
    await model.evaluateModel(
      data.audio,
      (f, o) => {
        frames.push(...f)
        onsets.push(...o)
      },
      (progress) => postMessage({ progress }),
    )
    postMessage({ frames, onsets })
  } catch (e) {
    postMessage({ error: e.message })
  }
}
