# Trailer-style score for the presentation video, synthesised with numpy (no samples, no licences).
# 80 BPM, one scene = 2 bars = 6 s, so every scene cut lands on a bass hit.
# Usage: python docs/video/sound.py out.wav
import sys, wave
import numpy as np

SR = 44100; T = 92.5; n = int(SR * T); t = np.arange(n) / SR
rng = np.random.default_rng(5)
L = np.zeros(n); R = np.zeros(n)
B = 0.75; T0 = 6.0; DROP = 54.0; CK = 78.0; FIN = 85.5; CLICK = 38.25

def add(sig, at, g=1.0, pan=0.0):
    i = int(round(at * SR))
    if i < 0: sig = sig[-i:]; i = 0
    m = min(len(sig), n - i)
    if m <= 0: return
    L[i:i + m] += sig[:m] * g * (1 - max(0, pan)); R[i:i + m] += sig[:m] * g * (1 + min(0, pan))

def tt(d): return np.arange(int(d * SR)) / SR
def saw(f, x, harm=10):
    s = np.zeros(len(x))
    for k in range(1, harm + 1):
        if f * k > 9000: break
        s += np.sin(2 * np.pi * f * k * x) / k
    return s
def stab(f, d=0.16, harm=8):            # short string note for the ostinato
    x = tt(d + 0.12); return saw(f, x, harm) * np.minimum(1, x / 0.006) * np.exp(-x * 16)
def strings(f, d, bright=6):            # long bowed note
    x = tt(d); s = sum(saw(f + det, x, bright) for det in (-0.6, 0, 0.7))
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * x)
    return s * vib * np.minimum(1, x / 0.5) * np.minimum(1, (d - x) / 0.6)
def braam(f, d=3.2):                    # the trailer horn
    x = tt(d); s = sum(saw(f * m + det, x, 14) for m in (1, 1.5, 2) for det in (-0.9, 0, 1.1))
    env = np.minimum(1, x / 0.09) * np.exp(-x * 1.1)
    return np.tanh(s * env * 0.9)
def boom(g=1.0, d=2.6):                 # sub hit on every cut
    x = tt(d); f = 30 + 75 * np.exp(-x * 9)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 1.9) + rng.standard_normal(len(x)) * np.exp(-x * 35) * 0.35) * g
def taiko(f0=95):
    x = tt(0.55); f = 48 + (f0 - 48) * np.exp(-x * 22)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x * 7) + rng.standard_normal(len(x)) * np.exp(-x * 60) * 0.3
def noise(d, k=1):
    z = rng.standard_normal(int(d * SR))
    return np.convolve(z, np.ones(k) / k, 'same') if k > 1 else z
def crash(d=3.0):
    z = noise(d); z = z - np.convolve(z, np.ones(6) / 6, 'same'); x = tt(d); return z * np.exp(-x * 1.6)
def snare():
    x = tt(0.25); z = noise(0.25); z = z - np.convolve(z, np.ones(14) / 14, 'same'); return z * np.exp(-x * 20) + np.sin(2 * np.pi * 190 * x) * np.exp(-x * 30) * 0.6
def tick():
    x = tt(0.05); z = noise(0.05); z = z - np.convolve(z, np.ones(5) / 5, 'same'); return z * np.exp(-x * 110)
def riser(d):
    x = tt(d); f = 140 * 2 ** (x / d * 2.2)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.5 + noise(d, 14) * 2.2) * (x / d) ** 2.8
def swell(d):                           # reverse-cymbal feel into a cut
    x = tt(d); z = noise(d); z = z - np.convolve(z, np.ones(8) / 8, 'same'); return z * (x / d) ** 3.5
def bell(f, d=2.4):
    x = tt(d); return (np.sin(2 * np.pi * f * x) + 0.35 * np.sin(2 * np.pi * 2.01 * f * x) + 0.12 * np.sin(2 * np.pi * 3.02 * f * x)) * np.exp(-x * 2.0) * np.minimum(1, x / 0.004)
def sub(f, d):
    x = tt(d); return (np.sin(2 * np.pi * f * x) + 0.3 * np.sin(2 * np.pi * 2 * f * x)) * np.minimum(1, x / 0.02) * np.minimum(1, (d - x) / 0.08)

# D minor: i – VI – III – VII. (root, chord tones, long melody notes)
CH = {'Dm': (73.42, [146.83, 174.61, 220.0], [440.0, 587.33]), 'Bb': (58.27, [116.54, 146.83, 174.61], [466.16, 587.33]),
      'F': (87.31, [174.61, 220.0, 261.63], [440.0, 523.25]), 'C': (65.41, [130.81, 164.81, 196.0], [392.0, 659.25])}
SEQ = ['Dm', 'Bb', 'F', 'C'] * 3      # 8 stations + 4 dashboard scenes
OST = [0, 2, 1, 2, 0, 2, 1, 2]

# ---- intro: drone, lonely piano notes, one braam, riser into station 1
add(braam(73.42 / 2, 4.5), 0.05, 0.10); add(boom(1.0), 0.02, 0.5)
add(strings(73.42, 7.0, 3), 0, 0.012); add(strings(36.71, 7.0, 2), 0, 0.03)
for i, (w, f) in enumerate([(0.4, 587.33), (1.1, 698.46), (1.9, 880.0), (3.4, 587.33)]): add(bell(f), w, 0.07, 0.3 * (-1) ** i)
add(riser(2.4), T0 - 2.4, 0.07); add(swell(1.2), T0 - 1.2, 0.05)

for k, c in enumerate(SEQ):
    s = T0 + 6 * k; root, tones, mel = CH[c]
    lvl = min(1.0, k / 7); drop = k >= 8
    brk = k == 5                         # silence before the approve click
    on = lambda at: not (brk and at < CLICK)
    add(boom(0.7 + 0.5 * lvl + (0.3 if drop else 0)), s + 0.02, 0.42)
    if k: add(swell(0.9), s - 0.9, 0.04 + 0.03 * lvl)
    if k in (4, 8, 10) : add(braam(root, 3.6), s + 0.03, 0.085 if drop else 0.06)
    if drop and k % 2 == 0: add(crash(), s, 0.05)
    add(strings(root, 6.4, 3), s - 0.2, 0.014 + 0.012 * lvl)                       # low pedal
    # ostinato: 8ths at first, 16ths from station 3 on
    stp = B / 2 if k < 2 else B / 4
    for i in range(int(6 / stp)):
        at = s + i * stp
        if not on(at): continue
        f = tones[OST[i % 8]] * (1 if k < 4 else 2)
        acc = 1.0 if i % (4 if k >= 2 else 2) == 0 else 0.62
        add(stab(f), at, (0.028 + 0.034 * lvl) * acc, 0.4 * np.sin(i * 1.7))
        if k >= 6 and i % 2 == 0: add(stab(f * 2, 0.1, 5), at, 0.012 + 0.008 * lvl, -0.4 * np.sin(i))
    # sub bass
    if k >= 2:
        for b in range(8):
            at = s + b * B
            if on(at) and (k >= 4 or b % 2 == 0): add(sub(root / (2 if root > 70 else 1), B * (0.9 if k >= 4 else 1.8)), at, 0.16 + 0.05 * lvl)
    # drums: taiko pattern grows; half-time weight in the drop
    pat = [] if k < 2 else [0, 4] if k < 4 else [0, 3, 4, 6] if k < 6 else [0, 1.5, 3, 4, 5.5, 6, 7]
    for b in pat:
        at = s + b * B
        if on(at): add(taiko(110 if b in (0, 4) else 85), at, (0.3 + 0.12 * lvl) * (1.0 if b in (0, 4) else 0.7), 0.25 if b % 2 else -0.15)
    if k >= 6:
        for b in (2, 6):
            if on(s + b * B): add(snare(), s + b * B, 0.11 + (0.05 if drop else 0))
    if k >= 4:
        for i in range(16):
            at = s + i * B / 2
            if on(at) and i % 2 == 1: add(tick(), at, 0.035, 0.3)
    # melody: long string notes from station 5, octave doubled in the drop
    if k >= 4:
        for j, f in enumerate(mel):
            at = s + j * 3
            if not on(at + 0.5) and j == 0: continue
            add(strings(f, 3.3, 7), at, 0.012 + 0.012 * lvl, -0.2)
            if k >= 6: add(strings(f * 2, 3.3, 4), at, 0.006 + 0.005 * lvl, 0.25)
    if k in (1, 3):
        for j, f in enumerate(mel): add(bell(f), s + j * 3, 0.05, 0.3 * (-1) ** j)
    if k == 7:                           # build into the dashboard part
        for i in range(16): add(snare(), DROP - 1.5 + i * 1.5 / 16, 0.035 + 0.011 * i)
        add(riser(3.0), DROP - 3.0, 0.09)

# approve click after the silence, payment chime
x = tt(0.05); add(noise(0.05) * np.exp(-x * 160) + np.sin(2 * np.pi * 900 * x) * np.exp(-x * 90), CLICK + 0.06, 0.25)
add(boom(1.1), CLICK + 0.02, 0.4); add(braam(CH['Bb'][0], 2.2), CLICK + 0.03, 0.05)
for j, f in enumerate([1174.66, 1396.91, 1760.0]): add(bell(f, 1.6), 43.55 + j * 0.09, 0.045)

# ---- checklist: ticking clock, one bell per tick mark, long riser, half a second of silence, then the hit
add(boom(0.9), CK + 0.02, 0.4)
add(strings(36.71, 7.0, 2), CK, 0.035); add(strings(73.42, 7.0, 3), CK, 0.012)
for i in range(int(6.9 / (B / 2))): add(tick(), CK + i * B / 2, 0.05 if i % 2 == 0 else 0.03, 0.4 * (-1) ** i)
for j, f in enumerate([587.33, 659.25, 698.46, 880.0, 1174.66]): add(bell(f), CK + 2.2 + 0.6 * j, 0.09, 0.25 * (-1) ** j)
for b in range(4, 9): add(taiko(90), CK + b * B, 0.14 + 0.05 * (b - 4))
for i in range(12): add(snare(), FIN - 1.7 + i * 1.2 / 12, 0.03 + 0.012 * i)
add(riser(4.2), FIN - 4.7, 0.11)
x = tt(0.05); add(noise(0.05) * np.exp(-x * 160) + np.sin(2 * np.pi * 900 * x) * np.exp(-x * 90), CK + 6.75 + 0.06, 0.25)

# ---- finale: everything at once on D major, long tail
add(boom(1.6, 4.0), FIN + 0.02, 0.6); add(braam(73.42, 5.5), FIN + 0.02, 0.12); add(crash(4.5), FIN, 0.08); add(taiko(120), FIN, 0.5)
for f in (146.83, 220.0, 293.66, 369.99, 440.0, 587.33): add(strings(f, 6.6, 6), FIN, 0.012)
for j, f in enumerate([587.33, 739.99, 880.0, 1174.66]): add(bell(f, 3.2), FIN + 0.75 * j, 0.07, 0.3 * (-1) ** j)
add(taiko(100), FIN + 3.0, 0.3); add(boom(1.0), FIN + 3.0, 0.3)

def verb(x):
    y = x.copy()
    for dl, g in ((0.089, .32), (0.151, .28), (0.263, .22), (0.397, .17), (0.587, .12), (0.811, .08)):
        k = int(dl * SR); y[k:] += x[:-k] * g
    return y
L = verb(L); R = verb(R)
arc = np.interp(t, [0, T0, T0 + 12, T0 + 30, DROP, CK, CK + 0.4, FIN - 0.5, FIN - 0.45, FIN - 0.05, FIN, T], [0.8, 0.7, 0.8, 0.95, 1, 1, 0.75, 0.95, 0.0, 0.0, 1, 1])
fade = np.minimum(1, t / 0.5) * np.minimum(1, (T - t) / 2.4)
st = np.stack([L, R], 1) * (fade * arc)[:, None]
st = np.tanh(st * 1.4) / np.tanh(1.4); st = st / np.abs(st).max() * 0.92
w = wave.open(sys.argv[1] if len(sys.argv) > 1 else 'sound.wav', 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
w.writeframes((st * 32767).astype('<i2').tobytes()); w.close()
for a, b in ((0, 6), (6, 30), (30, 54), (54, 78), (78, 85.5), (85.5, 92.5)):
    print(a, b, round(float(np.sqrt((st[int(a * SR):int(b * SR)] ** 2).mean())), 3))
