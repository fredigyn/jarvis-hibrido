# -*- coding: utf-8 -*-
"""
Gera opcoes de som de SISTEMA (processamento / atividade de maquina, nao musica)
para o MODO TRABALHANDO do Jarvis.

Saida: C:\\jarvis\\sons-candidatos\\sistema\\0N-nome.ogg (loop perfeito, mono, 44.1 kHz)
Sem batida, sem escala, sem melodia: ventoinha, cliques de disco, reles, blips
de dados, zumbido eletrico e afins. Tudo periodico em T para o loop emendar
exato; eventos usam wrap-around (o rabo de um som perto do fim entra no comeco).

Uso:  python scripts\\gerar-sons-sistema.py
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
OUT_DIR = ROOT / "sons-candidatos" / "sistema"
TMP_DIR = pathlib.Path(tempfile.gettempdir()) / "jarvis-som" / "sistema"


# ----------------------------------------------------------------------------- util
def rms(x):
    return float(np.sqrt(np.mean(np.square(x, dtype=np.float64)) + 1e-20))


def q(freq, T):
    """Quantiza a frequencia para um numero inteiro de ciclos no loop."""
    return round(freq * T) / T


def tone(t, freq, harmonics=(1.0,), phases=None, T=None):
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


def noise_burst(n, lo, hi, seed=0):
    """Ruido passa-faixa de duracao curta (para cliques)."""
    rng = np.random.default_rng(seed)
    x = rng.standard_normal(n)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    f = np.maximum(f, 1e-6)
    g = 1.0 / (1.0 + (lo / f) ** 4.0) / (1.0 + (f / hi) ** 4.0)
    y = np.fft.irfft(X * g, n)
    return y / (np.max(np.abs(y)) + 1e-12)


def add_at(buf, t0, y, gain=1.0):
    """Soma y em buf com wrap-around (loop)."""
    n = len(buf)
    i0 = int(round(t0 * SR)) % n
    idx = (i0 + np.arange(len(y))) % n
    np.add.at(buf, idx, y * gain)


# ----------------------------------------------------------------------------- timbres
def tick(freq=3000.0, decay=0.005, noise=0.5, seed=0, body=0.0):
    """Clique mecanico curto: ressonancia + ruido de banda alta."""
    dur = max(decay * 8.0, 0.024)
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    att = 1.0 - np.exp(-t / 0.00035)
    env = att * np.exp(-t / decay)
    ring = (np.sin(2 * np.pi * freq * t + 0.2) * np.exp(-t / (decay * 0.8))
            + 0.5 * np.sin(2 * np.pi * freq * 1.83 * t + 1.3) * np.exp(-t / (decay * 0.45)))
    nz = noise_burst(n, max(1200.0, freq * 0.6), min(9000.0, freq * 2.4), seed)
    y = (1.0 - noise) * ring + noise * 1.5 * nz
    if body > 0.0:
        y += body * np.sin(2 * np.pi * freq * 0.27 * t + 0.1) * np.exp(-t / (decay * 2.4))
    y *= env
    r = min(int(0.003 * SR), n)
    y[-r:] *= np.linspace(1.0, 0.0, r)
    return y


def thunk(f0=190.0, f1=85.0, dur=0.15, decay=0.05, noise_amt=0.18, seed=0):
    """Baque grave e curto (cabeca do HD, rele, etc.)."""
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    f = f1 + (f0 - f1) * np.exp(-t / 0.02)
    ph = 2 * np.pi * np.cumsum(f) / SR
    e = (1.0 - np.exp(-t / 0.0015)) * np.exp(-t / decay)
    y = np.sin(ph) * e
    if noise_amt:
        nz = noise_burst(n, 110.0, 900.0, seed) * np.exp(-t / 0.012) * (1.0 - np.exp(-t / 0.001))
        y += noise_amt * nz
    r = int(0.012 * SR)
    y[-r:] *= np.linspace(1.0, 0.0, r)
    return y


def beep(freq=1245.0, dur=0.085, harm=0.22, attack=0.005, release=0.03):
    """Bipe curto de status, timbre digital suave."""
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    y = (np.sin(2 * np.pi * freq * t)
         + harm * np.sin(2 * np.pi * 3 * freq * t + 0.4)
         + harm * 0.35 * np.sin(2 * np.pi * 5 * freq * t + 0.9))
    e = np.ones(n)
    a = max(1, int(attack * SR))
    r = max(1, min(n, int(release * SR)))
    e[:a] = np.linspace(0.0, 1.0, a) ** 1.5
    e[-r:] = np.linspace(1.0, 0.0, r) ** 1.5
    return y * e


def bell(freq=1568.0, dur=1.0):
    """Sino de terminal (parciais inarmonicas)."""
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    y = (1.00 * np.sin(2 * np.pi * freq * t) * np.exp(-t / 0.32)
         + 0.42 * np.sin(2 * np.pi * freq * 2.76 * t + 0.5) * np.exp(-t / 0.11)
         + 0.18 * np.sin(2 * np.pi * freq * 5.40 * t + 1.1) * np.exp(-t / 0.045))
    y *= 1.0 - np.exp(-t / 0.0012)
    r = int(0.03 * SR)
    y[-r:] *= np.linspace(1.0, 0.0, r)
    return y


def data_blip(f0, f1, dur=0.03, harm=0.3):
    """Bipe/chirp curtinho de dados."""
    n = int(round(dur * SR))
    t = np.arange(n) / SR
    f = f0 + (f1 - f0) * (t / max(t[-1], 1e-9))
    ph = 2 * np.pi * np.cumsum(f) / SR
    y = np.sin(ph) + harm * np.sin(3 * ph + 0.3) + harm * 0.4 * np.sin(5 * ph + 0.9)
    e = np.ones(n)
    a = max(1, int(0.0015 * SR))
    r = max(1, int(min(0.010, dur * 0.4) * SR))
    e[:a] = np.linspace(0.0, 1.0, a)
    e[-r:] = np.linspace(1.0, 0.0, r)
    return y * e


# ----------------------------------------------------------------------------- eventos
def add_hdd_cluster(buf, t0, n_ticks, spacing, jitter, seed, amp=1.0, body=0.0):
    """Rajada de cliques de busca/leitura de HD."""
    rng = np.random.default_rng(seed)
    t = t0
    for i in range(n_ticks):
        f = rng.uniform(2400.0, 4200.0)
        d = rng.uniform(0.0028, 0.0065)
        a = amp * rng.uniform(0.55, 1.0) * (1.0 if i % 2 == 0 else 0.82)
        y = tick(freq=f, decay=d, noise=0.55, seed=seed * 97 + i, body=body)
        add_at(buf, t, y, a)
        t += max(0.018, spacing + rng.uniform(-jitter, jitter))
    return t


def add_packet(buf, t0, n_blips, span, seed, amp=1.0):
    """Pacote de dados: sequencia irregular de blips/chirps curtos."""
    rng = np.random.default_rng(seed)
    grid = np.linspace(0.0, span, n_blips)
    jitter = rng.uniform(-0.32, 0.32, n_blips) * (span / max(n_blips, 1))
    times = np.clip(grid + jitter, 0.0, span)
    for dt in times:
        f0 = rng.uniform(1200.0, 3300.0)
        if rng.random() < 0.28:
            f0 *= 0.62
        f1 = f0 * (1.0 + rng.uniform(-0.18, 0.18))
        dur = rng.uniform(0.022, 0.042)
        a = amp * rng.uniform(0.55, 1.0)
        y = data_blip(f0, f1, dur, harm=rng.uniform(0.18, 0.42))
        add_at(buf, t0 + float(dt), y, a)


def add_crunch(buf, t0, dur, rate, seed, amp=1.0):
    """Crunch de processamento: micro-cliques rapidos."""
    rng = np.random.default_rng(seed)
    count = max(1, int(round(dur * rate)))
    grid = np.linspace(0.0, dur, count)
    times = grid + rng.uniform(-0.25, 0.25, count) * (dur / count)
    for i, dt in enumerate(times):
        f = rng.uniform(1900.0, 4200.0)
        d = rng.uniform(0.0018, 0.0038)
        y = tick(freq=f, decay=d, noise=0.8, seed=seed * 131 + i, body=0.0)
        add_at(buf, t0 + max(0.0, float(dt)), y, amp * rng.uniform(0.45, 1.0))


def add_relay_cluster(buf, t0, n_clicks, spacing, jitter, seed, amp=1.0):
    """Cliques de rele: mais graves e com corpo que o clique de HD."""
    rng = np.random.default_rng(seed)
    t = t0
    for i in range(n_clicks):
        f = rng.uniform(850.0, 1750.0)
        d = rng.uniform(0.008, 0.016)
        a = amp * rng.uniform(0.55, 1.0)
        y = tick(freq=f, decay=d, noise=0.38, seed=seed * 113 + i, body=0.25)
        add_at(buf, t, y, a)
        t += max(0.035, spacing + rng.uniform(-jitter, jitter))


def add_flutter(buf, t0, dur, rate, seed, amp=1.0):
    """Leitor de cartao: flutuar rapido de micro-cliques."""
    rng = np.random.default_rng(seed)
    count = max(1, int(round(dur * rate)))
    grid = np.linspace(0.0, dur, count)
    times = grid + rng.uniform(-0.3, 0.3, count) * (dur / count)
    for i, dt in enumerate(times):
        f = rng.uniform(2600.0, 4400.0)
        d = rng.uniform(0.0022, 0.0045)
        y = tick(freq=f, decay=d, noise=0.65, seed=seed * 137 + i, body=0.0)
        add_at(buf, t0 + max(0.0, float(dt)), y, amp * rng.uniform(0.5, 1.0))


def tape_swell(T, t0, dur, seed):
    """Sopro de fita: ruido 450-1900 Hz com envelope suave em loop."""
    n = int(round(T * SR))
    t = np.arange(n) / SR
    d = ((t - t0 + T / 2) % T) - T / 2
    e = np.where(np.abs(d) <= dur / 2, np.cos(np.pi * d / dur) ** 2, 0.0)
    y = band_noise(T, 450.0, 1900.0, seed=seed, order=1.5) * e
    flutter = np.sin(2 * np.pi * (round(17.0 * T) / T) * t)
    y *= 0.85 + 0.15 * flutter
    return y / (np.max(np.abs(y)) + 1e-12)


# ----------------------------------------------------------------------------- saida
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
    I = None
    peak = None
    for line in p.stderr.splitlines():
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
    print(f"  {name}: {len(x)/SR:.2f}s  src={len(x)} dec={n_dec}  LUFS={I}  peak={peak} dBFS  "
          f"size={ogg.stat().st_size} B")
    return ogg


# ----------------------------------------------------------------------------- 01
def gerar_disco_processando():
    """Disco Processando: ventoinha + cliques de HD + bip de status. 12 s."""
    T = 12.0
    n = int(round(T * SR))
    t = np.arange(n) / SR

    # ventoinha (ruido de banda larga em duas camadas + respiracao lenta)
    fan = (0.80 * band_noise(T, 75.0, 380.0, seed=101, order=1.2)
           + 0.30 * band_noise(T, 380.0, 1300.0, seed=102, order=1.2)
           + 0.05 * band_noise(T, 1300.0, 4500.0, seed=103, order=1.5))
    fan *= 0.88 + 0.12 * lfo(t, T, 1, -np.pi / 2)
    fan /= rms(fan)

    # zumbido eletrico discreto
    hum = (0.50 * tone(t, 100.0, (1.0, 0.4, 0.18, 0.08), T=T)
           + 0.22 * tone(t, 150.0, (1.0, 0.25), T=T)
           + 0.10 * tone(t, 200.0, (1.0,), T=T))
    hum *= 0.90 + 0.10 * lfo(t, T, 1, 0.7)
    hum /= rms(hum)

    bed = 0.74 * fan + 0.26 * hum
    bed /= rms(bed)

    # atividade de disco
    hdd = np.zeros(n)
    for t0, amp in [(0.55, 0.55), (1.86, 0.70), (4.55, 0.60), (8.00, 0.70), (10.90, 0.50)]:
        add_at(hdd, t0, thunk(seed=int(t0 * 100)), amp)
    add_hdd_cluster(hdd, 0.62, 3, 0.070, 0.012, seed=11, amp=0.85)
    add_hdd_cluster(hdd, 1.96, 14, 0.047, 0.008, seed=12, amp=0.75)
    add_hdd_cluster(hdd, 3.40, 2, 0.110, 0.020, seed=13, amp=0.80)
    add_hdd_cluster(hdd, 4.63, 9, 0.042, 0.007, seed=14, amp=0.70)
    add_hdd_cluster(hdd, 6.10, 4, 0.065, 0.015, seed=15, amp=0.85)
    add_hdd_cluster(hdd, 6.56, 2, 0.100, 0.020, seed=16, amp=0.70)
    add_hdd_cluster(hdd, 8.09, 16, 0.045, 0.009, seed=17, amp=0.72)
    add_hdd_cluster(hdd, 9.70, 2, 0.120, 0.020, seed=18, amp=0.80)
    add_hdd_cluster(hdd, 10.99, 3, 0.075, 0.012, seed=19, amp=0.80)
    add_hdd_cluster(hdd, 11.55, 5, 0.050, 0.008, seed=20, amp=0.60)
    hdd /= np.max(np.abs(hdd))

    # bipes de status (um curto, um duplo)
    beeps = np.zeros(n)
    add_at(beeps, 2.95, beep(1245.0, 0.085), 1.0)
    add_at(beeps, 9.22, beep(1245.0, 0.070), 0.90)
    add_at(beeps, 9.34, beep(1245.0, 0.070), 0.75)
    beeps /= np.max(np.abs(beeps))

    mix = 1.00 * bed + 1.35 * hdd + 0.40 * beeps
    return T, mix


# ----------------------------------------------------------------------------- 02
def gerar_pacotes_de_dados():
    """Pacotes de Dados: blips/chirps em rajadas + crunch de processamento. 10 s."""
    T = 10.0
    n = int(round(T * SR))
    t = np.arange(n) / SR

    air = band_noise(T, 320.0, 1400.0, seed=201, order=1.2)
    low = band_noise(T, 55.0, 200.0, seed=202, order=1.2)
    hum = (0.55 * tone(t, 100.0, (1.0, 0.35, 0.15), T=T)
           + 0.25 * tone(t, 150.0, (1.0, 0.2), T=T))
    hum /= rms(hum)
    bed = 0.58 * air + 0.22 * low + 0.20 * hum
    bed *= 0.90 + 0.10 * lfo(t, T, 2, 0.4)
    bed /= rms(bed)

    fx = np.zeros(n)
    add_crunch(fx, 0.35, 0.45, 34, seed=31, amp=0.80)
    add_packet(fx, 1.25, 9, 0.55, seed=41, amp=0.85)
    add_crunch(fx, 2.25, 0.55, 30, seed=32, amp=0.78)
    add_packet(fx, 3.30, 12, 0.70, seed=42, amp=0.85)
    add_crunch(fx, 4.45, 0.40, 38, seed=33, amp=0.75)
    add_packet(fx, 5.20, 4, 0.18, seed=43, amp=0.80)
    add_packet(fx, 5.72, 10, 0.50, seed=44, amp=0.85)
    add_crunch(fx, 6.70, 0.65, 32, seed=34, amp=0.78)
    add_packet(fx, 7.85, 8, 0.45, seed=45, amp=0.85)
    add_crunch(fx, 8.70, 0.50, 36, seed=35, amp=0.76)
    add_packet(fx, 8.80, 5, 0.25, seed=46, amp=0.75)
    add_packet(fx, 9.48, 6, 0.35, seed=47, amp=0.82)
    fx /= np.max(np.abs(fx))

    mix = 1.00 * bed + 1.15 * fx
    return T, mix


# ----------------------------------------------------------------------------- 03
def gerar_mainframe_antigo():
    """Mainframe Antigo: zumbido, reles, leitor de cartao, fita e sino. 12 s."""
    T = 12.0
    n = int(round(T * SR))
    t = np.arange(n) / SR

    hum = tone(t, 50.0, (1.0, 0.55, 0.32, 0.18, 0.09, 0.05), T=T)
    hum *= 0.86 + 0.14 * lfo(t, T, 1, 0.5)
    hum /= rms(hum)
    hiss = band_noise(T, 1700.0, 6500.0, seed=301, order=1.5) * (0.80 + 0.20 * lfo(t, T, 2, 0.0))
    hiss /= rms(hiss)
    room = band_noise(T, 35.0, 130.0, seed=302, order=1.2)
    room /= rms(room)
    bed = 0.36 * hum + 0.34 * hiss + 0.30 * room
    bed /= rms(bed)

    fx = np.zeros(n)
    for t0, amp in [(0.55, 0.55), (5.05, 0.60), (10.25, 0.50)]:
        add_at(fx, t0, thunk(160.0, 72.0, 0.18, 0.06, seed=int(t0 * 100)), amp)
    add_relay_cluster(fx, 0.92, 5, 0.090, 0.025, seed=51, amp=0.85)
    add_relay_cluster(fx, 2.52, 3, 0.125, 0.030, seed=52, amp=0.80)
    add_relay_cluster(fx, 5.90, 4, 0.095, 0.025, seed=53, amp=0.85)
    add_relay_cluster(fx, 7.40, 6, 0.080, 0.022, seed=54, amp=0.85)
    add_relay_cluster(fx, 9.28, 3, 0.120, 0.030, seed=55, amp=0.80)
    add_relay_cluster(fx, 10.78, 5, 0.088, 0.024, seed=56, amp=0.82)
    add_flutter(fx, 4.20, 0.55, 45, seed=61, amp=0.72)
    add_flutter(fx, 8.05, 0.45, 48, seed=62, amp=0.68)
    fx /= np.max(np.abs(fx))

    extra = np.zeros(n)
    for t0, dur, seed in [(1.55, 0.75, 71), (6.85, 0.90, 72)]:
        extra += tape_swell(T, t0, dur, seed)
    add_at(extra, 3.10, bell(1568.0, 1.0), 0.80)
    add_at(extra, 9.82, bell(1568.0, 1.0), 0.70)
    extra /= np.max(np.abs(extra))

    mix = 1.00 * bed + 1.25 * fx + 0.60 * extra
    return T, mix


# ----------------------------------------------------------------------------- 04
def gerar_ventoinha_e_carga():
    """Ventoinha e Carga: ventoinha que sobe/desce + cliques raros. 14 s."""
    T = 14.0
    n = int(round(T * SR))
    t = np.arange(n) / SR

    swell = 0.5 - 0.5 * np.cos(2 * np.pi * t / T)  # 0 -> 1 -> 0, loop exato

    fan = (0.80 * band_noise(T, 65.0, 340.0, seed=401, order=1.2)
           + 0.26 * band_noise(T, 340.0, 1150.0, seed=402, order=1.2)
           + 0.045 * band_noise(T, 1150.0, 3600.0, seed=403, order=1.5))
    fan *= 0.86 + 0.14 * swell
    fan /= rms(fan)

    hum = (0.55 * tone(t, 100.0, (1.0, 0.35, 0.15), T=T)
           + 0.20 * tone(t, 150.0, (1.0, 0.2), T=T))
    hum /= rms(hum)

    # "carga": murmurinho pulsante baixo + chiado fino que sobem no meio do loop
    rate = round(22.0 * T) / T
    murmur = band_noise(T, 150.0, 650.0, seed=404, order=1.5)
    murmur *= (0.55 + 0.45 * np.sin(2 * np.pi * rate * t)) ** 2
    murmur *= swell
    murmur /= rms(murmur)

    whine = band_noise(T, 2300.0, 3400.0, seed=405, order=1.8) * (swell ** 2)
    whine /= rms(whine)

    bed = 0.82 * fan + 0.18 * hum + 0.10 * murmur + 0.035 * whine
    bed /= rms(bed)

    fx = np.zeros(n)
    for t0 in (1.80, 3.40, 6.90, 7.55, 10.40, 12.20):
        add_at(fx, t0, thunk(200.0, 95.0, 0.12, 0.04, seed=int(t0 * 100)), 0.18)
        rng = np.random.default_rng(int(t0 * 1000))
        add_at(fx, t0 + 0.03,
               tick(freq=rng.uniform(2600.0, 3800.0), decay=rng.uniform(0.003, 0.0055),
                    noise=0.6, seed=int(t0 * 100)), 0.55)
    add_hdd_cluster(fx, 5.35, 7, 0.048, 0.008, seed=81, amp=0.70)
    add_hdd_cluster(fx, 8.95, 3, 0.070, 0.012, seed=82, amp=0.60)
    fx /= np.max(np.abs(fx))

    mix = 1.00 * bed + 0.95 * fx
    return T, mix


def main():
    jobs = [
        ("01-disco-processando", gerar_disco_processando),
        ("02-pacotes-de-dados", gerar_pacotes_de_dados),
        ("03-mainframe-antigo", gerar_mainframe_antigo),
        ("04-ventoinha-e-carga", gerar_ventoinha_e_carga),
    ]
    print("Gerando sons de sistema em", OUT_DIR)
    for name, fn in jobs:
        T, mix = fn()
        print(f"- {name} (T={T:.1f}s)")
        finalize(name, mix)
    print("ok")


if __name__ == "__main__":
    sys.exit(main())
