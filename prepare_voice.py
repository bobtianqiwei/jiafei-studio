# prepare_voice.py developed by Bob Tianqi Wei
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

vocal, original = sys.argv[1:]
with sf.SoundFile(vocal) as track:
    if track.samplerate != 48000 or len(track) != 10069473:
        raise ValueError("Expected the 48 kHz Ye Hua Xiang vocal export")
    track.seek(31 * track.samplerate)
    verse = track.read(9 * track.samplerate, always_2d=True).mean(axis=1)

# Keep the original first second intact so the scream has the same sample boundaries.
intro, rate = sf.read(original, frames=44100, dtype="int16")
if rate != 44100 or intro.shape != (44100,):
    raise ValueError("Expected the original mono 44.1 kHz voice bank")
verse = resample_poly(verse, 147, 160)
verse /= max(1, np.max(np.abs(verse)))
pcm = np.rint(verse * 32767).astype(np.int16)
target = Path("public/voice.wav")
target.parent.mkdir(exist_ok=True)
sf.write(target, np.concatenate([intro, pcm]), rate)
