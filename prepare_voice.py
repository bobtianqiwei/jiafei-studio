# prepare_voice.py developed by Bob Tianqi Wei
import json
import struct
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

vocal, original = sys.argv[1:3]
cuts = Path(sys.argv[3] if len(sys.argv) > 3 else "previews/voice-cuts.tsv")
with sf.SoundFile(vocal) as track:
    if track.samplerate != 48000 or len(track) != 10069473:
        raise ValueError("Expected the 48 kHz Ye Hua Xiang vocal export")
    if not cuts.exists():
        if len(sys.argv) > 3:
            raise FileNotFoundError(cuts)
        track.seek(31 * track.samplerate)
    x = track.read(-1 if cuts.exists() else 9 * track.samplerate, always_2d=True).mean(axis=1)

# Keep the original first second intact so the scream has the same sample boundaries.
intro, rate = sf.read(original, frames=44100, always_2d=True)
intro = np.rint(np.clip(intro.mean(axis=1) * 32768, -32768, 32767)).astype(np.int16)
if rate != 44100 or intro.shape != (44100,):
    raise ValueError("Expected the original 44.1 kHz clip")
x = resample_poly(x, 147, 160)
pcm = np.rint(x * (32767 / max(1, np.max(np.abs(x))))).astype(np.int16)
parts = [intro]
index = []
if cuts.exists():
    for row in cuts.read_text().splitlines():
        name, start, end = row.split()
        # Exclude the male rap and instrumental break in this export.
        if float(start) < 138.3 and float(end) > 103.31:
            continue
        a, b = round(float(start) * rate), round(float(end) * rate)
        if not 0 <= a < b <= len(pcm):
            raise ValueError(row)
        parts.append(pcm[a:b])
        index.append([name, b - a])
else:
    parts.append(pcm)

target = Path("public/voice.wav")
target.parent.mkdir(exist_ok=True)
sf.write(target, np.concatenate(parts), rate)
if index:
    # A private RIFF chunk keeps the ordered labels and frame counts with the samples.
    data = json.dumps(index, separators=(",", ":")).encode()
    with target.open("r+b") as f:
        f.seek(0, 2)
        f.write(struct.pack("<4sI", b"jsyl", len(data)) + data)
        if len(data) % 2:
            f.write(b"\0")
        size = f.tell() - 8
        f.seek(4)
        f.write(struct.pack("<I", size))
