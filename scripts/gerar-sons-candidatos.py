# -*- coding: utf-8 -*-
"""
Gera tres candidatos de som para o MODO TRABALHANDO do Jarvis.

Saida: C:\\jarvis\\sons-candidatos\\0N-nome.ogg (loop perfeito, mono, 44.1 kHz)
Cada som tem duracao e BPM escolhidos para o loop fechar exato (frequencias e
envelopes periodicos em T). OGG Vorbis foi escolhido ao MP3 porque o loop
emenda sem artefato de codec nas bordas (o MP3 distorce os primeiros/ultimos
frames e cria um estalo discreto a cada volta).

Uso:  python scripts\\gerar-sons-candidatos.py
"""
import math
import pathlib
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "sons-candidatos"
TMP_DIR = pathlib.Path(tempfile.gettempdir()) / "jarvis-som"


# ----------------------------------------------------------------------------- util
def rms(x):
    return float(np.sqrt(np.mean(np.square(x, dtype=np.float64)) + 1e-20))


def db(x):
    return 20.0 * math.log10(max(float(x), 1e-12))


def q(freq, T):
    """Quantiza a frequencia para um numero inteiro de ciclos no loop."""
    return round(freq * T) / T


def tone(t, freq, harmonics=(1.0,), phases=None, T=None):
    """Soma de harmonicos em seno; freq quantizada -> loop continuo."""
    if T is not None:
        freq = q(freq, T)
    y = np.zeros_like(t)
    for i, a in enumerate(harmonics):
        ph = phases[i] if phases else 0.37 * (i + 1)
        y += a * np.sin(2 * np.pi * freq * (i + 1) * t + ph)
    return y


def lfo(t, T, cycles, phase=0.0):
    return np.sin(2 * np.pi * cycles * t / T + phase)


def band_noise(T, lo, hi, seed=1, order=2.0):
    """Ruido periodico com passa-faixa suave (FFT) - loop exato."""
    rng = np.random.default_rng(seed)
    n = int(round(T * SR))
    x = rng.standard_normal(n)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    f = np.maximum(f, 1e-6)
    g = 1.0 / (1.0 + (lo / f) ** (2 * order)) / (1.0 + (f / hi) ** (2 * order))
    y = np.fft.irfft(X * g, n)
    return y / rms(y)


def add_at(buf, t0, y, gain=1.0):
    """Soma y em buf com wrap-around (loop)."""
    n = len(buf)
    i0 = int(round(t0 * SR)) % n
    idx = (i0 + np.arange(len(y))) % n
    np.add.at(buf, idx, y * gain)


def env_ar(n, attack, decay, release=0.008):
    t = np.arange(n) / SR
    e = (1.0 - np.exp(-t / attack)) * np.exp(-t / decay)
    r = min(int(release * SR), n)
    e[-r:] *= np.linspace(1.0, 0.0, r)
    return e


def pluck(freq, dur, decay, attack=0.004, bright=0.6, harmonics=7):
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    y = np.zeros(n)
    for h in range(1, harmonics + 1):
        fh = freq * h
        if fh > SR * 0.45:
            break
        y += (bright ** (h - 1)) * np.sin(2 * np.pi * fh * t + 0.31 * h)
    return y * env_ar(n, attack, decay)


def thump(dur, f0, f1, pitch_tau, decay, amp=1.0):
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t / pitch_tau)
    ph = 2 * np.pi * np.cumsum(f) / SR
    e = (1.0 - np.exp(-t / 0.002)) * np.exp(-t / decay)
    r = int(0.008 * SR)
    e[-r:] *= np.linspace(1.0, 0.0, r)
    return amp * e * np.sin(ph)


def write_wav(path, x, sr=SR):
    x = np.asarray(x, dtype=np.float64)
    peak = np.max(np.abs(x))
    if peak > 0.999:
        x = x / peak * 0.999
    data = (x * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(data.tobytes())


def measure_lufs(path):
    p = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true", "-f", "null", "-"],
        capture_output=True, text=True, errors="replace",
    )
    out = p.stderr
    I = None
    peak = None
    for line in out.splitlines():
        s = line.strip()
        if s.startswith("I:") and "LUFS" in s:
            try:
                I = float(s.split()[1])
            except Exception:
                pass
        if s.startswith("Peak:") and "dBFS" in s:
            try:
                peak = float(s.split()[1])
            except Exception:
                pass
    return I, peak


def encode_ogg(wav_path, ogg_path, quality=3):
    subprocess.run(
        ["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(wav_path),
         "-c:a", "libvorbis", "-q:a", str(quality), "-ar", str(SR), "-ac", "1", str(ogg_path)],
        check=True,
    )


def decode_len(path):
    p = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
        capture_output=True, check=True,
    )
    return len(p.stdout) // 4


def finalize(name, mix, target_lufs=-17.0, quality=3):
    """Normaliza para o alvo de loudness com limitador suave (teto -1 dBFS)."""
    TMP_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    wav = TMP_DIR / f"{name}.wav"
    ogg = OUT_DIR / f"{name}.ogg"
    ceiling = 0.891  # -1 dBFS
    x = mix / np.max(np.abs(mix)) * ceiling
    for _ in range(4):
        # limitador suave: so age quando o pico passa do teto
        if np.max(np.abs(x)) > ceiling:
            x = np.tanh(x / ceiling) * ceiling
        write_wav(wav, x)
        I, peak = measure_lufs(wav)
        if I is None:
            break
        diff = target_lufs - I
        if abs(diff) < 0.15:
            break
        x = x * (10.0 ** (diff / 20.0))
    if np.max(np.abs(x)) > ceiling:
        x = np.tanh(x / ceiling) * ceiling
    write_wav(wav, x)
    encode_ogg(wav, ogg, quality)
    I, peak = measure_lufs(ogg)
    n_dec = decode_len(ogg)
    n_src = len(x)
    print(f"  {name}: {len(x)/SR:.2f}s  src={n_src} dec={n_dec}  LUFS={I}  peak={peak} dBFS  "
          f"size={ogg.stat().st_size} B")
    return ogg


# ----------------------------------------------------------------------------- A
def gerar_pulso_reator():
    """Pulso do Reator: 100 BPM, 9.6 s (16 tempos). Grave quente + pulso analogico."""
    T = 9.6
    n = int(round(T * SR))
    t = np.arange(n) / SR
    beat = 60.0 / 100.0  # 0.6 s
    eighth = beat / 2.0

    # 1) drone quente (D2 + A2 + D3 + A3) com ducking no tempo
    duck = 1.0 - 0.26 * np.exp(-((t % beat) / 0.13))
    swell = 0.84 + 0.16 * lfo(t, T, 2, -np.pi / 2)
    drone = (
        0.55 * tone(t, 73.42, (1.0, 0.32, 0.16, 0.07, 0.03), T=T)
        + 0.30 * tone(t, 110.0, (1.0, 0.22, 0.08), T=T)
        + 0.18 * tone(t, 146.83, (1.0, 0.15), T=T) * (0.70 + 0.30 * lfo(t, T, 1, 0.5))
        + 0.10 * tone(t, 220.0, (1.0, 0.10), T=T) * (0.60 + 0.40 * lfo(t, T, 2, 1.1))
    )
    drone *= duck * swell
    drone /= rms(drone)

    # 2) baixo pulsante: D2 / A2 alternando a cada tempo
    bass = np.zeros(n)
    for b in range(16):
        f = 73.42 if b % 2 == 0 else 110.0
        y = pluck(f, 0.55, 0.22, attack=0.006, bright=0.42, harmonics=4)
        add_at(bass, b * beat, y, 1.0 if b % 4 == 0 else 0.82)
    bass /= rms(bass)

    # 3) thump suave no tempo (kick de seno)
    kick = np.zeros(n)
    for b in range(16):
        y = thump(0.30, 120.0, 62.0, 0.022, 0.075)
        add_at(kick, b * beat, y, 1.0 if b % 2 == 0 else 0.78)
    kick /= rms(kick)

    # 4) arpejo de plucks quentes em 8os (Dm7) - 32 passos
    arp = np.zeros(n)
    pat = [146.83, 220.0, 293.66, 220.0, 174.61, 220.0, 261.63, 220.0,
           146.83, 220.0, 293.66, 220.0, 196.00, 220.0, 261.63, 220.0]
    for s in range(32):
        f = pat[s % 16]
        vel = 1.0 if s % 8 == 0 else (0.86 if s % 4 == 0 else 0.72)
        y = pluck(f, 0.5, 0.13, attack=0.004, bright=0.52, harmonics=6)
        add_at(arp, s * eighth, y, vel)
    arp /= rms(arp)

    # 5) respiro (ruido passa-faixa) + brilho agudo bem discreto
    breath = band_noise(T, 650.0, 2200.0, seed=11) * (0.55 + 0.45 * lfo(t, T, 4, 0.3))
    breath /= rms(breath)
    shimmer = (
        tone(t, 880.0, (1.0,), T=T) * (0.5 + 0.5 * lfo(t, T, 2, 0.0))
        + 0.7 * tone(t, 1174.66, (1.0,), T=T) * (0.5 + 0.5 * lfo(t, T, 3, 1.0))
    )
    shimmer /= rms(shimmer)

    mix = 0.42 * drone + 0.30 * bass + 0.19 * kick + 0.26 * arp + 0.045 * breath + 0.022 * shimmer
    return T, mix


# ----------------------------------------------------------------------------- B
def gerar_scanner_dados():
    """Scanner de Dados: 120 BPM, 10 s (20 tempos). Blips digitais + relogio + pad."""
    T = 10.0
    n = int(round(T * SR))
    t = np.arange(n) / SR
    beat = 0.5
    sixteenth = beat / 4.0  # 0.125 s

    # 1) pad Dm9 discreto
    pad = (
        0.40 * tone(t, 146.83, (1.0, 0.20, 0.07), T=T)
        + 0.34 * tone(t, 220.0, (1.0, 0.16, 0.05), T=T)
        + 0.28 * tone(t, 261.63, (1.0, 0.14), T=T) * (0.65 + 0.35 * lfo(t, T, 2, 0.4))
        + 0.24 * tone(t, 329.63, (1.0, 0.10), T=T) * (0.60 + 0.40 * lfo(t, T, 2, 1.7))
    )
    pad *= 0.85 + 0.15 * lfo(t, T, 1, -np.pi / 2)
    pad /= rms(pad)

    # 2) baixo suave em D2, um pulso por tempo
    bass = np.zeros(n)
    for b in range(20):
        y = pluck(73.42, 0.55, 0.24, attack=0.008, bright=0.35, harmonics=3)
        add_at(bass, b * beat, y, 1.0 if b % 4 == 0 else 0.80)
    bass /= rms(bass)

    # 3) relogio: ticks de ruido agudo em 8os (40 ticks), acento no tempo e no compasso
    tick_env = np.zeros(n)
    for s in range(40):
        amp = 0.9 if s % 8 == 0 else (0.55 if s % 2 == 0 else 0.28)
        m = int(0.06 * SR)
        tt = np.arange(m) / SR
        e = (1.0 - np.exp(-tt / 0.0008)) * np.exp(-tt / 0.011)
        e[-int(0.005 * SR):] *= np.linspace(1, 0, int(0.005 * SR))
        add_at(tick_env, s * (beat / 2.0), e, amp)
    ticks = band_noise(T, 3200.0, 7500.0, seed=23) * tick_env
    ticks /= rms(ticks)

    # 4) arpejo de blips (16 passos = 2 s, repetido 5x) em Dm9
    arp = np.zeros(n)
    pat = [
        (293.66, 1.00), None, (440.00, 0.80), (349.23, 0.72), None, (523.25, 0.95), (440.00, 0.72), None,
        (349.23, 0.82), (440.00, 0.72), None, (587.33, 0.95), (523.25, 0.82), None, (440.00, 0.76), (392.00, 0.68),
    ]
    for rep in range(5):
        for s, item in enumerate(pat):
            if item is None:
                continue
            f, vel = item
            y = pluck(f, 0.55, 0.125, attack=0.003, bright=0.50, harmonics=5)
            add_at(arp, rep * 2.0 + s * sixteenth, y, vel)
    # leve respiracao no volume do arpejo ao longo do loop
    arp *= 0.86 + 0.14 * lfo(t, T, 1, 0.2)
    arp /= rms(arp)

    # 5) blips de dados ocasionais (chirp curto) e brilho
    chirp = np.zeros(n)
    for t0, f0, f1 in [(2.875, 1400.0, 2100.0), (6.875, 1800.0, 1250.0)]:
        m = int(0.08 * SR)
        tt = np.arange(m) / SR
        f = f0 + (f1 - f0) * (tt / tt[-1])
        ph = 2 * np.pi * np.cumsum(f) / SR
        e = (1 - np.exp(-tt / 0.002)) * np.exp(-tt / 0.028)
        e[-int(0.006 * SR):] *= np.linspace(1, 0, int(0.006 * SR))
        add_at(chirp, t0, e * np.sin(ph), 1.0)
    chirp /= rms(chirp)
    shimmer = (
        tone(t, 880.0, (1.0,), T=T) * (0.5 + 0.5 * lfo(t, T, 2, 0.6))
        + 0.7 * tone(t, 1174.66, (1.0,), T=T) * (0.5 + 0.5 * lfo(t, T, 3, 2.0))
    )
    shimmer /= rms(shimmer)

    mix = 0.25 * pad + 0.28 * bass + 0.12 * ticks + 0.36 * arp + 0.055 * chirp + 0.020 * shimmer
    return T, mix


# ----------------------------------------------------------------------------- C
def gerar_deriva_orbital():
    """Deriva Orbital: 12 s, pad ambiente em 4 acordes (Dm9 -> Bbmaj7 -> Fadd9 -> Cadd9)."""
    T = 12.0
    n = int(round(T * SR))
    t = np.arange(n) / SR

    chords = [
        # (notas do pad, raiz do sub)
        ([146.83, 220.00, 329.63, 349.23], 73.42),    # Dm(add9): D A E F
        ([116.54, 174.61, 220.00, 293.66], 58.27),    # Bbmaj7: Bb F A D
        ([174.61, 261.63, 392.00, 440.00], 87.31),    # Fadd9: F C G A
        ([130.81, 196.00, 293.66, 329.63], 65.41),    # Cadd9: C G D E
    ]
    seg = T / len(chords)  # 3 s

    pad = np.zeros(n)
    bass = np.zeros(n)
    for i, (notes, root) in enumerate(chords):
        d = ((t - i * seg + T / 2) % T) - T / 2          # -6..6
        w = np.where(np.abs(d) <= seg, np.cos(np.pi * d / (2 * seg)) ** 2, 0.0)
        layer = np.zeros(n)
        for f in notes:
            fq = q(f, T)
            # duas camadas levemente desafinadas -> batimento lento e suave
            for det, ph in ((-1.0, 0.3), (1.0, 1.4)):
                ff = q(f + det * (1.0 / T), T)
                layer += tone(t, ff, (1.0, 0.42, 0.20, 0.10, 0.05, 0.025), phases=[ph * (k + 1) for k in range(6)])
        layer *= w * (0.86 + 0.14 * lfo(t, T, 1, i * 0.7))
        pad += layer
        bass += w * tone(t, q(root, T), (1.0, 0.18, 0.05))
    pad /= rms(pad)
    bass /= rms(bass)

    air = band_noise(T, 350.0, 1800.0, seed=37) * (0.55 + 0.45 * lfo(t, T, 1, -np.pi / 2))
    air /= rms(air)
    shimmer = (
        tone(t, 880.0, (1.0,), T=T) * (0.5 + 0.5 * lfo(t, T, 2, 0.0))
        + 0.75 * tone(t, 1174.66, (1.0,), T=T) * (0.5 + 0.5 * lfo(t, T, 2, 1.3))
        + 0.45 * tone(t, 1396.91, (1.0,), T=T) * (0.5 + 0.5 * lfo(t, T, 3, 2.2))
    )
    shimmer /= rms(shimmer)

    mix = 0.78 * pad + 0.26 * bass + 0.075 * air + 0.026 * shimmer
    return T, mix


def main():
    jobs = [
        ("01-pulso-do-reator", gerar_pulso_reator),
        ("02-scanner-de-dados", gerar_scanner_dados),
        ("03-deriva-orbital", gerar_deriva_orbital),
    ]
    print("Gerando candidatos em", OUT_DIR)
    for name, fn in jobs:
        T, mix = fn()
        print(f"- {name} (T={T:.1f}s)")
        finalize(name, mix)
    print("ok")


if __name__ == "__main__":
    sys.exit(main())
