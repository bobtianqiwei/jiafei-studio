# separate.py developed by Bob Tianqi Wei
import subprocess
import sys
import tempfile
from pathlib import Path

import imageio_ffmpeg
import soundfile as sf
import torch
from demucs.apply import apply_model
from demucs.pretrained import get_model

with tempfile.TemporaryDirectory() as folder:
    wav = Path(folder) / "input.wav"
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-loglevel", "error", "-i",
                    sys.argv[1], "-ar", "44100", "-ac", "2", str(wav)], check=True)
    mix = torch.from_numpy(sf.read(wav, dtype="float32")[0].T.copy())

model = get_model("955717e8").eval()
ref = mix.mean(0)
scale = ref.std().clamp_min(1e-6)
with torch.no_grad():
    stems = apply_model(model, ((mix - ref.mean()) / scale)[None], progress=True)[0]
voice = stems[model.sources.index("vocals")].mean(0) * scale
target = Path(sys.argv[2] if len(sys.argv) > 2 else "public/voice.wav")
sf.write(target, (voice * .95 / voice.abs().max().clamp_min(1e-6)).numpy(), 44100)
