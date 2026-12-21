# -*- coding: utf-8 -*-
"""
Extrai o audio de uma gravacao de tela, corta o trecho estavel e emenda em loop
perfeito (crossfade de potencia igual), nivelado em -17 LUFS, mono 44.1 kHz, ogg.

Uso:  python editar-som-gravacao.py <video> <saida.ogg> [inicio=2.2] [fim=6.1] [xfade=0.45]
"""
import pathlib
import subprocess
import sys
import tempfile
import wave

import numpy as np

SR = 44100


def ler_wav(path):
    with wave.open(str(path)) as w:
        assert w.getframerate() == SR and w.getnchannels() == 1
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float64) / 32768.0


def gravar_wav(path, x):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767.0).astype(np.int16).tobytes())


def lufs(path):
    p = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128=peak=true",
                        "-f", "null", "-"], capture_output=True, text=True, errors="replace")
    val = None
    for linha in p.stderr.splitlines():
        s = linha.strip()
        if s.startswith("I:") and "LUFS" in s:
            val = float(s.split()[1])
    return val


def main():
    video, saida = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
    ini = float(sys.argv[3]) if len(sys.argv) > 3 else 2.2
    fim = float(sys.argv[4]) if len(sys.argv) > 4 else 6.1
    xf_s = float(sys.argv[5]) if len(sys.argv) > 5 else 0.45

    tmp = pathlib.Path(tempfile.mkdtemp())
    bruto = tmp / "bruto.wav"
    subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(video), "-vn", "-ac", "1",
                    "-ar", str(SR), str(bruto)], check=True)
    x = ler_wav(bruto)

    c = x[int(ini * SR):int(fim * SR)]
    xf = int(xf_s * SR)
    L = len(c)
    # loop: o fim (c[L-xf:]) some enquanto o comeco (c[:xf]) entra; potencia igual
    t = np.linspace(0.0, np.pi / 2, xf)
    r = c[:L - xf].copy()
    r[:xf] = c[:xf] * np.sin(t) + c[L - xf:] * np.cos(t)

    # nivela em -17 LUFS com teto de -1 dBFS
    teto = 0.891
    y = r / (np.max(np.abs(r)) + 1e-12) * 0.5
    w1 = tmp / "n.wav"
    for _ in range(4):
        gravar_wav(w1, y)
        i = lufs(w1)
        if i is None or abs(-17.0 - i) < 0.15:
            break
        y = y * (10.0 ** ((-17.0 - i) / 20.0))
        if np.max(np.abs(y)) > teto:
            y = np.tanh(y / teto) * teto
    gravar_wav(w1, y)

    saida.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(w1), "-c:a", "libvorbis",
                    "-q:a", "4", "-ar", str(SR), "-ac", "1", str(saida)], check=True)

    # relatorio: emenda do loop e loudness final
    emenda = abs(y[0] - y[-1])
    vizinho = float(np.mean(np.abs(np.diff(y))))
    print(f"loop={len(y)/SR:.2f}s  LUFS={lufs(saida)}  pico={np.max(np.abs(y)):.3f}  "
          f"salto_na_emenda={emenda:.4f} (medio entre amostras={vizinho:.4f})  tamanho={saida.stat().st_size} B")


if __name__ == "__main__":
    main()
