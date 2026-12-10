#!/usr/bin/env python3
"""Primitivas de áudio do recorte da voz (tools/recortar-voz.py): ler e gravar pelo ffmpeg, o envelope em dB, os fades e o nível.

O numpy é obrigatório. O ffmpeg abre qualquer formato na leitura e grava PCM 16 bits mono 48 kHz na escrita. Não toca áudio.
"""
import subprocess
from pathlib import Path

import numpy as np

TAXA = 48000


def ler(caminho: Path) -> np.ndarray:
    """Qualquer áudio que o ffmpeg abra → mono, 48 kHz, float32 em [-1, 1]."""
    p = subprocess.run(["ffmpeg", "-v", "error", "-i", str(caminho), "-ac", "1", "-ar", str(TAXA), "-f", "f32le", "-"], check=True, capture_output=True)
    return np.frombuffer(p.stdout, dtype=np.float32).copy()


def envelope_db(x: np.ndarray, janela_ms: float = 1.0) -> np.ndarray:
    """Energia de `x` em dB, numa janela móvel de `janela_ms`."""
    n = max(1, round(TAXA * janela_ms / 1000))
    return 20 * np.log10(np.sqrt(np.convolve(x**2, np.ones(n) / n, "same")) + 1e-9)


def fade_out(y: np.ndarray, amostras: int) -> None:
    """Fade-out de cosseno nas últimas `amostras` (ou em tudo, se `y` for menor), sem estalo no fim."""
    f = min(amostras, len(y))
    if f > 0:  # y[-0:] seria o array inteiro
        y[-f:] *= 0.5 * (1 + np.cos(np.linspace(0, np.pi, f)))


def normalizar(y: np.ndarray, pico_db: float) -> np.ndarray:
    """`y` com o pico levado a `pico_db` dBFS."""
    return y * (10 ** (pico_db / 20) / max(1e-9, float(np.abs(y).max())))


def gravar_wav(y: np.ndarray, wav: Path) -> None:
    """PCM 16 bits mono 48 kHz."""
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "s16le", "-ar", str(TAXA), "-ac", "1", "-i", "-", str(wav)], input=(np.clip(y, -1, 1) * 32767).astype("<i2").tobytes(), check=True)
