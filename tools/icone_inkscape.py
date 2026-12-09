#!/usr/bin/env python3
"""O desenho do SVG pelo Inkscape, com as falhas traduzidas para ErroIcone."""
import subprocess
from pathlib import Path

from PIL import Image

from icone_comum import abrir_rgba
from icone_svg import ErroIcone


def falha_do_inkscape(svg: Path, e: Exception) -> ErroIcone:
    """A mensagem do script para cada jeito de o Inkscape falhar (ausente, lento ou com erro, citando o que ele disse)."""
    if isinstance(e, FileNotFoundError):
        return ErroIcone("não achei o Inkscape (instale e deixe no PATH)")
    if isinstance(e, subprocess.TimeoutExpired):
        return ErroIcone(f"o Inkscape passou de 300 s desenhando {svg.name}")
    detalhe = (e.stderr or e.stdout or "").strip()[-400:]
    return ErroIcone(f"o Inkscape falhou desenhando {svg.name} (código {e.returncode})" + (f": {detalhe}" if detalhe else ""))


def desenhar(svg: Path, largura: int) -> Image.Image:
    """Desenha o SVG com o Inkscape em `<nome>-grande.png`, ao lado dele, e devolve a imagem em RGBA."""
    saida = svg.with_name(f"{svg.stem}-grande.png")
    try:
        subprocess.run(["inkscape", str(svg), "--export-type=png", f"--export-width={largura}", "--export-background-opacity=0",
                        f"--export-filename={saida}"], check=True, capture_output=True, text=True, timeout=300)
    except (FileNotFoundError, subprocess.TimeoutExpired, subprocess.CalledProcessError) as e:
        raise falha_do_inkscape(svg, e) from e
    return abrir_rgba(saida)
