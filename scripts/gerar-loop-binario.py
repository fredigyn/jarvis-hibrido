# -*- coding: utf-8 -*-
"""
Gera o loop do modo trabalhando a partir do MP3 'binary code interface'
(compilacao de SFX de computador sci-fi).

Estrutura da fonte: ciclo de ~13 s repetido; o trecho 6.4-19.4 s e o ciclo
mais rico em bipes/estalos digitais (o 'data processing' caracteristico).
O loop emenda o inicio do ciclo seguinte sobre o inicio do ciclo atual com
crossfade linear (conteudo correlacionado, ~0.9), normaliza em -17 LUFS e
codifica em OGG Vorbis q5.
"""
import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 48000
FONTE = Path.home() / "Downloads" / (
    "binary-code-interface-sound-effects-sci-fi-computer-beeps-data-processing-sounds-128-ytshorts.savetube.me.mp3"
)
SAIDA_DIR = Path(__file__).resolve().parent.parent / "sons-candidatos" / "binario"
T0 = 6.4          # inicio do ciclo
L = 623_982       # duracao do ciclo em amostras (pico de correlacao ~13 s)
XFADE = 0.6       # crossfade em segundos
ALVO_LUFS = -17.0
TETO_DBFS = -1.0


def carregar() -> np.ndarray:
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(FONTE),
         "-f", "f32le", "-ac", "2", "-ar", str(SR), "-"],
        capture_output=True, check=True,
    ).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).astype(np.float64)


def montar_loop(x: np.ndarray) -> np.ndarray:
    i0 = int(round(T0 * SR))
    nx = int(round(XFADE * SR))
    s = x[i0:i0 + L + nx]
    if len(s) < L + nx:
        raise SystemExit("trecho insuficiente na fonte")
    out = s[:L].copy()
    k = (np.arange(nx) + 0.5) / nx          # 0 -> 1
    out[:nx] = s[:nx] * k[:, None] + s[L:L + nx] * (1.0 - k)[:, None]
    return out


def medir_lufs(wav: Path) -> float:
    p = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(wav),
         "-af", "ebur128", "-f", "null", "-"],
        capture_output=True, text=True,
    )
    vals = [ln.split("I:")[1].split("LUFS")[0].strip()
            for ln in p.stderr.splitlines() if "I:" in ln and "LUFS" in ln]
    return float(vals[-1])


def main() -> int:
    SAIDA_DIR.mkdir(parents=True, exist_ok=True)
    x = carregar()
    loop = montar_loop(x)

    bruto = SAIDA_DIR / "_loop-bruto.wav"
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2",
         "-i", "pipe:0", "-c:a", "pcm_f32le", str(bruto)],
        input=loop.astype(np.float32).tobytes(), check=True,
    )

    lufs = medir_lufs(bruto)
    ganho_db = ALVO_LUFS - lufs
    loop *= 10 ** (ganho_db / 20)
    pico = 20 * np.log10(np.abs(loop).max() + 1e-12)
    if pico > TETO_DBFS:
        loop *= 10 ** ((TETO_DBFS - pico) / 20)
        print(f"  teto aplicado: pico {pico:.2f} -> {TETO_DBFS:.2f} dBFS")

    final_wav = SAIDA_DIR / "binary-code-loop.wav"
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2",
         "-i", "pipe:0", "-c:a", "pcm_s24le", str(final_wav)],
        input=loop.astype(np.float32).tobytes(), check=True,
    )

    ogg = SAIDA_DIR / "binary-code-loop.ogg"
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(final_wav),
         "-c:a", "libvorbis", "-qscale:a", "5", str(ogg)],
        check=True,
    )

    print(f"fonte: {FONTE.name}")
    print(f"trecho: {T0:.2f}s .. {T0 + L / SR:.3f}s ({L / SR:.4f}s)")
    print(f"loudness bruto: {lufs:.1f} LUFS -> ganho {ganho_db:+.1f} dB")
    print(f"pico final: {20 * np.log10(np.abs(loop).max() + 1e-12):.2f} dBFS")
    print(f"wav: {final_wav} ({final_wav.stat().st_size} B)")
    print(f"ogg: {ogg} ({ogg.stat().st_size} B)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
