"""Leitura do áudio de uma tentativa para tools/analisar-tentativas.py: WAV direto (só a biblioteca padrão) e o resto pelo ffmpeg."""
from __future__ import annotations

import shutil
import struct
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Callable, Iterator, NamedTuple

PCM = 1
FLOAT = 3
EXTENSIVEL = 0xFFFE


@dataclass(frozen=True)
class Formato:
    """O bloco fmt: código do formato (já resolvido no WAVE_FORMAT_EXTENSIBLE), canais, taxa e bits por amostra."""

    codigo: int
    canais: int
    taxa: int
    bits: int


def _float(simbolo: str) -> Callable[[bytes, int], list[float]]:
    return lambda corpo, n: list(struct.unpack(f"<{n}{simbolo}", corpo))


def _inteiro(simbolo: str, escala: int) -> Callable[[bytes, int], list[float]]:
    return lambda corpo, n: [v / escala for v in struct.unpack(f"<{n}{simbolo}", corpo)]


def _pcm8(corpo: bytes, _n: int) -> list[float]:
    return [(v - 128) / 128 for v in corpo]


def _pcm24(corpo: bytes, _n: int) -> list[float]:
    return [int.from_bytes(corpo[i:i + 3], "little", signed=True) / 8388608 for i in range(0, len(corpo), 3)]


# (código, bits) -> decodificador(corpo, número de valores) em valores de −1 a 1
DECODIFICADORES: dict[tuple[int, int], Callable[[bytes, int], list[float]]] = {
    (FLOAT, 32): _float("f"),
    (FLOAT, 64): _float("d"),
    (PCM, 8): _pcm8,
    (PCM, 16): _inteiro("h", 32768),
    (PCM, 32): _inteiro("i", 2147483648),
    (PCM, 24): _pcm24,
}


class _Bloco(NamedTuple):
    ident: bytes
    corpo: bytes
    fmt: Formato | None  # o último bloco fmt visto ANTES deste


def _blocos(b: bytes) -> Iterator[_Bloco]:
    """Cada bloco RIFF depois do cabeçalho WAVE (blocos de tamanho ímpar têm um byte de enchimento)."""
    pos = 12
    fmt = None
    while pos + 8 <= len(b):
        tam = struct.unpack_from("<I", b, pos + 4)[0]
        bloco = _Bloco(b[pos:pos + 4], b[pos + 8:pos + 8 + tam], fmt)
        yield bloco
        fmt = _formato(bloco.corpo) if bloco.ident == b"fmt " else fmt
        pos += 8 + tam + (tam & 1)


def _formato(corpo: bytes) -> Formato:
    codigo, canais, taxa = struct.unpack_from("<HHI", corpo, 0)
    bits = struct.unpack_from("<H", corpo, 14)[0]
    if codigo == EXTENSIVEL and len(corpo) >= 26:
        codigo = struct.unpack_from("<H", corpo, 24)[0]
    return Formato(codigo, canais, taxa, bits)


def _mono(brutos: list[float], canais: int) -> list[float]:
    if canais == 1:
        return brutos
    return [sum(brutos[i:i + canais]) / canais for i in range(0, len(brutos), canais)]


def ler_wav(caminho: Path) -> tuple[list[float], int, int]:
    """(amostras mono de −1 a 1, taxa, canais originais). PCM inteiro de 8/16/24/32 bits ou float de 32/64 bits (WAVE_FORMAT_EXTENSIBLE incluído)."""
    b = caminho.read_bytes()
    if len(b) < 12 or b[:4] != b"RIFF" or b[8:12] != b"WAVE":
        raise ValueError(f"{caminho}: não é WAV (RIFF/WAVE)")
    return _ler_data(caminho, next((bloco for bloco in _blocos(b) if bloco.ident == b"data"), None))


def _ler_data(caminho: Path, data: _Bloco | None) -> tuple[list[float], int, int]:
    """Os valores de todos os canais, de −1 a 1, misturados em mono (o resto que não fecha um quadro é descartado)."""
    if data is None:
        raise ValueError(f"{caminho}: sem bloco data")
    fmt = data.fmt
    if fmt is None:
        raise ValueError(f"{caminho}: bloco data antes do fmt")
    quadro = fmt.bits // 8 * fmt.canais
    n = len(data.corpo) // quadro  # um quadro de 0 bytes falha aqui, antes de olhar o formato (como sempre foi)
    decodificar = DECODIFICADORES.get((fmt.codigo, fmt.bits))
    if decodificar is None:
        raise ValueError(f"{caminho}: WAV não suportado (formato {fmt.codigo}, {fmt.bits} bits)")
    return _mono(decodificar(data.corpo[:n * quadro], n * fmt.canais), fmt.canais), fmt.taxa, fmt.canais


def ler_audio(caminho: Path) -> tuple[list[float], int, int]:
    """WAV direto; o resto (Opus em .ogg/.webm, AAC em .m4a/.mp4) passa pelo ffmpeg para WAV mono de 48 kHz."""
    if caminho.suffix.lower() == ".wav":
        return ler_wav(caminho)
    if not shutil.which("ffmpeg"):
        raise ValueError(f"{caminho}: só WAV é lido direto; para {caminho.suffix} instale o ffmpeg (ou converta: ffmpeg -i ARQ -ac 1 -ar 48000 -c:a pcm_s16le saida.wav)")
    with tempfile.TemporaryDirectory() as d:
        return _converter(caminho, Path(d) / "a.wav")


def _converter(caminho: Path, saida: Path) -> tuple[list[float], int, int]:
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(caminho), "-vn", "-ac", "1", "-ar", "48000", "-c:a", "pcm_s16le", str(saida)],
                       capture_output=True, text=True)
    if r.returncode != 0:
        raise ValueError(f"{caminho}: o ffmpeg falhou: {r.stderr.strip()}")
    return ler_wav(saida)
