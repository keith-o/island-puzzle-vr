"""Cuts the game's sounds (public/sounds) out of the original recordings listed in public/sounds/CREDITS.md.

    python3 tools/make_sounds.py <folder of originals>

Needs numpy, scipy and ffmpeg. Originals are named as below (Freesound "fs<number>.mp3", xeno-canto "xc<number>.mp3").
Loops are made to repeat exactly: the end is faded into the start, and a little of the start is repeated after it, so
the game can loop between two points inside the file and never meet the silence an mp3 adds at its ends.
"""
import subprocess, sys
from pathlib import Path
import numpy as np
from scipy.signal import butter, istft, sosfiltfilt, stft

SRC, OUT, SR = Path(sys.argv[1]), Path(__file__).parent.parent / "public/sounds", 48000
PAD = 0.25  # seconds repeated at each end of a loop: must match LOOP_PAD in src/audio.ts

def load(name, start=0, length=None, ch=1):
    cmd = ["ffmpeg", "-loglevel", "error", "-ss", str(start)] + (["-t", str(length)] if length else []) + ["-i", str(SRC / f"{name}.mp3"), "-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"]
    return np.frombuffer(subprocess.run(cmd, capture_output=True, check=True).stdout, np.float32).reshape(-1, ch).astype(float)

def band(x, lo=None, hi=None, order=4):
    if lo: x = sosfiltfilt(butter(order, lo, "high", fs=SR, output="sos"), x, axis=0)
    if hi: x = sosfiltfilt(butter(order, hi, "low", fs=SR, output="sos"), x, axis=0)
    return x

def fade(x, a=0.002, b=0.03):
    x = x.copy(); n, m = max(1, int(a * SR)), max(1, int(b * SR))
    x[:n] *= np.linspace(0, 1, n)[:, None]; x[-m:] *= (np.linspace(1, 0, m) ** 2)[:, None]
    return x

peak = lambda x, db: x * 10 ** (db / 20) / np.abs(x).max()
rms = lambda x, db: x * 10 ** (db / 20) / np.sqrt((x ** 2).mean())

def save(name, x, rate):
    x = np.clip(x, -0.98, 0.98).astype(np.float32)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", "-", "-map_metadata", "-1", "-b:a", rate, str(OUT / f"{name}.mp3")], input=x.tobytes(), check=True)
    print(f"{name:10} {len(x) / SR:6.2f} s  peak {20 * np.log10(np.abs(x).max()):5.1f}  rms {20 * np.log10(np.sqrt((x ** 2).mean())):5.1f}")

def loop(x, cross):
    n = int(cross * SR); t = np.linspace(0, np.pi / 2, n)[:, None]
    body = x[:-n].copy(); body[:n] = body[:n] * np.sin(t) + x[-n:] * np.cos(t)
    p = int(PAD * SR)
    return np.concatenate([body[-p:], body, body[:p]])

def level(x, db=9, win=1.5):
    """Even out slow swells and the odd very loud call, by at most `db`."""
    n = int(win * SR); e = np.sqrt(np.convolve((x ** 2).mean(1), np.ones(n) / n, "same")) + 1e-6
    return x / np.clip(e / np.median(e), 1, 10 ** (db / 20))[:, None]

def tame(x, over=20, keep=0.3):
    """Hold back the odd very loud call: any pitch more than `over` dB above its own usual level keeps `keep` of the
    excess. Working pitch by pitch, the forest behind the call stays just as loud."""
    out = []
    for c in x.T:
        _, _, Z = stft(c, SR, nperseg=2048)
        db = 20 * np.log10(np.abs(Z) + 1e-9); top = np.median(db, axis=1, keepdims=True) + over
        Z = Z * 10 ** (-np.clip(db - top, 0, None) * (1 - keep) / 20)
        out.append(istft(Z, SR, nperseg=2048)[1][: len(x)])
    return np.stack(out, 1)

def onset(x, near):
    """The start of the hit nearest a time, to the sample or so."""
    a = int(max(0, near - 0.03) * SR); w = np.abs(x[a:a + int(0.1 * SR), 0])
    return a + int(np.argmax(w > 0.12 * w.max())) - int(0.001 * SR)

# --- beds -------------------------------------------------------------------------------------------------------------
# The rumble under both forest recordings is wind on the microphones; nothing that lives there is that low.
save("forest", rms(loop(tame(band(load("abaca", 128, 78, 2), 260)), 4), -27), "96k")
save("kadavu", rms(loop(tame(band(load("aporee_53955_61676", 226, 72, 2), 260)), 4), -27), "96k")
save("surf", rms(loop(band(load("aporee_34851_40058", 60, 48), 70, 2600, 2), 5), -22), "64k")
save("drag", rms(loop(level(band(load("fs637357", 31, 10), 90), 6, 0.3), 1), -20), "80k")

# --- wood -------------------------------------------------------------------------------------------------------------
hits = load("fs319213")
for i, t in enumerate([2.92, 4.11, 5.29, 8.32, 11.51, 13.63, 15.84, 19.33]):
    a = onset(hits, t); save(f"knock{i + 1}", peak(fade(hits[a:a + int(0.32 * SR)], 0.0005, 0.12), -3), "96k")
for i, t in enumerate([1.27, 9.57, 21.63]):
    a = onset(hits, t); save(f"tap{i + 1}", peak(fade(band(hits[a:a + int(0.16 * SR)], 250), 0.0005, 0.08), -6), "96k")
# Home: a heavy wooden impact, a clean knock on top for the edge of it, and a deep thud below for the weight.
heavy, deep = load("fs164590"), load("fs449955")
for i, (t, k) in enumerate([(0.05, 12.50), (0.30, 4.79), (0.51, 20.70)]):
    n = int(0.45 * SR); mix = np.zeros((n, 1))
    for x, a, g in [(heavy, onset(heavy, t), 0.8), (hits, onset(hits, k), 0.5), (deep, onset(deep, 0.07), 0.6)]:
        s = x[a:a + (int(0.2 * SR) if x is heavy else n)]; s = fade(s / np.abs(s).max(), 0.0005, 0.1); mix[:len(s)] += g * s
    save(f"home{i + 1}", peak(mix, -1), "96k")

# --- the birds --------------------------------------------------------------------------------------------------------
lory = band(load("xc607142"), 3000)
w = int(0.02 * SR); e = np.sqrt((lory[: len(lory) // w * w, 0].reshape(-1, w) ** 2).mean(1)); on = e > np.median(e) * 4
calls, i = [], 0
while i < len(on):
    if on[i]:
        j = i; gap = 0
        while j < len(on) and gap < 18: gap = 0 if on[j] else gap + 1; j += 1
        calls.append((i * 0.02, (j - gap) * 0.02, e[i:j].max())); i = j
    i += 1
best = sorted(sorted([c for c in calls if 0.12 < c[1] - c[0] < 1.6], key=lambda c: -c[2])[:6])
print("lory calls:", [(round(a, 2), round(b, 2)) for a, b, _ in best])
for i, (a, b, _) in enumerate(best):
    save(f"lory{i + 1}", peak(fade(lory[int(max(0, a - 0.04) * SR): int((b + 0.1) * SR)], 0.02, 0.08), -4), "96k")
save("wings", peak(fade(band(load("fs240469", 0, 0.45), 150), 0.005, 0.08), -4), "80k")

# --- finished ---------------------------------------------------------------------------------------------------------
save("conch", peak(fade(load("fs64830", 1.25, 5.6), 0.03, 1.6), -4), "96k")
save("lali1", peak(fade(load("fs373447"), 0.0005, 0.3), -3), "96k")
save("lali2", peak(fade(load("fs375699"), 0.0005, 0.1), -3), "96k")
