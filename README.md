# Jiafei Studio

Turn everything into Jiafei.

[![Jiafei Studio with the Goldberg Aria loaded in the piano roll](jiafei-studio.png)](https://bobtianqiwei.com/jiafei-studio/)

Jiafei Studio is a browser sampler and piano roll. Import a MIDI file or song, map the melody to syllables, and export a mono 22.05 kHz WAV. The browser processes your files locally. Reloading clears your session.

[Open Jiafei Studio](https://bobtianqiwei.com/jiafei-studio/)

## Run

Use Node.js 22. Run `npm ci`, then `npm run dev`. With the server running and Chrome installed, run `npm test` in another terminal. Run `npm run build` for a static site in `dist`.

## Voice bank

The default voice bank is built from a female vocal stem of *Ye Hua Xiang* extracted and exported by Bob Tianqi Wei. It includes 292 syllable samples and the scream from the earlier [Myinstants edit](https://www.myinstants.com/en/instant/jiafei-ye-hua-xiang-35735/). The app loads the prepared `public/voice.wav` by default. The source recordings and editing files remain local.

The bundled voice samples are provided for noncommercial experimentation and exchange only. They are excluded from the code's MIT license. Rights in the original recordings remain with their respective holders.

To use another recording, open the voice bank, enter space-separated syllable labels, and load a trimmed vocal. The slicer searches for low energy near each expected boundary. Long pauses and uneven delivery reduce accuracy. If the default bank fails to load, the app falls back to synthetic vowels.

### Build the voice bank locally

With the 48 kHz vocal stem, the earlier scream source, and the syllable timings, run the commands below. Each row of `previews/voice-cuts.tsv` gives a syllable label and its start and end in seconds. The script skips the male rap, writes the WAV to `public/voice.wav`, and embeds the syllable index. Pass a different path to `separate.py` when using it to isolate your own samples so the bundled bank stays available.

```sh
python3.11 -m venv .venv
.venv/bin/python -m pip install numpy scipy soundfile
.venv/bin/python prepare_voice.py "yehuaxiang vocal.aif" previews/jiafei-original.mp3 previews/voice-cuts.tsv
```

## Play and edit

- The default demo uses the opening of the Goldberg Aria. The app tries to connect to Web MIDI on startup. If the browser blocks audio, click inside the page.
- A chord advances the lyrics once. In live play, different keys pressed within 100 ms of the first key share a syllable while held together. In the piano roll, overlapping notes within 50 ms on the same track share a syllable. Editing the syllable applies to the entire chord.
- Space plays or pauses. Click the ruler to seek. Use the piano, computer keys starting at A, or Web MIDI in a supported browser on localhost or HTTPS. Hold a key to sustain the vowel and release it to fade out. Long notes in the piano roll and WAV export keep the original syllable ending.
- Click a blank cell to draw. Drag a note to move it or its right edge to resize. Right-click or press Delete to remove it. Select a note and choose a syllable to override the sequence. Click Scream to assign the original scream to the selected note in the reference bank.
- By phrase restarts the sequence after half a beat of silence or at a new eight-beat group. Random can also pick the scream.
- The track selector switches between voices and audio. Plus adds a voice and minus removes the current track. Undo restores edits. Backing audio starts at zero and stays at its original speed.
- MIDI preserves timing in seconds, including tempo changes, and skips percussion. The highest average part starts solo. Unmute other tracks as needed. For songs the app picks a prominent note at each onset and keeps the original mix muted. Dense arrangements can produce wrong notes. Use a separate instrumental for clean backing.
- Chaos Engine affects all vocal tracks. Surprise me randomizes all five effects and plays the result. Rendering happens in memory. Long songs and large chords can stall playback. The render limit is 15 minutes.

## Implementation

[Demucs](https://github.com/adefossez/demucs) prepares the optional stem. [Basic Pitch](https://github.com/spotify/basic-pitch-ts) runs in a worker. [Tone.js MIDI](https://github.com/Tonejs/Midi) reads scores. The voice engine estimates periods by normalized autocorrelation and overlap-adds pitch-synchronous grains. Grain spacing controls the note and vibrato. Reading each grain at a different speed approximates formant shifts. Unvoiced sounds and extreme shifts can buzz.

The sampler draws on the workflows of [auto-YTPMV](https://github.com/Jzurcc/auto-YTPMV) and [SlowSampler2](https://github.com/chsh2/SlowSampler2). I considered [Signalsmith Stretch](https://github.com/Signalsmith-Audio/signalsmith-stretch), [SoundTouchJS](https://github.com/cutterbl/SoundTouchJS) and [PyWORLD](https://github.com/JeremyCCHsu/Python-Wrapper-for-World-Vocoder). A small JavaScript renderer lets the keyboard, transport and exporter share one implementation with direct control over each syllable.

## GitHub Pages

Set the Pages source to **GitHub Actions**. **Publish Jiafei Studio** runs on pushes to `main` and can also be run manually. The workflow checks that the deployed build contains the bundled voice bank.

To embed the studio, add this iframe to your page. Web MIDI depends on browser support and permission.

```html
<iframe src="https://bobtianqiwei.com/jiafei-studio/"
        title="Jiafei Studio" allow="midi"
        style="width: 100%; height: 900px; border: 0"></iframe>
```

The original code is MIT licensed. Models and third-party libraries retain their own terms.
