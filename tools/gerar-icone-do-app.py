#!/usr/bin/env python3
"""Gera os ícones do APP (Android, iOS, desktop, favicon) a partir do SVG do símbolo.

(Não confundir com `tools/gerar-icones.mjs`, que gera os ícones da INTERFACE, em `src/lib/icones.json`.)

Uso:  python3 tools/gerar-icone-do-app.py [FONTE.svg]     (padrão: design/icone/icone.svg)

Precisa do Inkscape (desenha o SVG), do Pillow e do `tauri` do projeto (`npx tauri icon`). Rode da raiz do repositório. Sobrescreve
`src-tauri/icons/**`, os ícones de `src-tauri/gen/**` (o que existir) e `static/favicon.png`.

O desenho tem uma convenção, e o script confere: os DOIS PRIMEIROS caminhos preenchidos são a moldura dourada e a placa azul-escuro (o
"quadrado arredondado"); o resto é o símbolo (livro, nota, teclado). Um grupo inicial de traços finos (`stroke`, sobra de vetorização
automática) só desenha fios de 2 px nas bordas e é descartado. Cada sistema recebe o que ele pede:

* **Padrão** (desktop, iOS, tiles do Windows, loja): o ícone completo, recortado rente à moldura. O iOS não aceita transparência: os cantos
  transparentes viram a cor da placa (`bg_color`).
* **Android adaptativo** (Android 8+): o sistema recorta o ícone em círculo, quadrado arredondado ou gota, então a moldura dourada seria
  cortada. O fundo é a cor lisa da placa e o primeiro plano é só o símbolo, reduzido para caber no CÍRCULO SEGURO (66 dp de uma tela de 108 dp).
* **Android 13 monocromático** (ícone temático): a silhueta do símbolo; só o alfa importa, e as partes escuras (nota, vãos do teclado) viram
  recortes.
* **iOS**: os PNGs saem do `tauri icon` em RGBA e são regravados em RGB (a App Store recusa canal alfa).

Os ícones do Android de antes do 8 (`ic_launcher.png` e `ic_launcher_round.png`, para o `minSdk` 24 do projeto) são montados pelo próprio
`tauri icon` a partir da frente e do fundo; no redondo o símbolo fica apertado.

A leitura do SVG fica em `icone_svg.py`, o desenho pelo Inkscape em `icone_inkscape.py` e as contas de imagem em `icone_imagem.py`.
"""
import json
import shutil
import subprocess
import sys
import tempfile
from itertools import filterfalse
from pathlib import Path
from typing import NamedTuple

from PIL import Image

from icone_imagem import ZONA_SEGURA, primeiro_plano, raio_maximo, recortar_quadrado, sem_alfa, silhueta
from icone_inkscape import desenhar
from icone_svg import Camadas, ErroIcone, separar_camadas

__all__ = ["Camadas", "ErroIcone", "ZONA_SEGURA", "desenhar", "gerar", "principal", "primeiro_plano", "raio_maximo", "recortar_quadrado", "sem_alfa", "separar_camadas", "silhueta"]

RAIZ = Path(__file__).resolve().parent.parent
FONTE = RAIZ / "design" / "icone" / "icone.svg"
TAMANHO = 1024  # lado das imagens de trabalho
FAVICON = 256


class Geracao(NamedTuple):
    """Uma geração numa pasta de trabalho: as imagens e o manifesto que o `tauri icon` lê, e o acerto do iOS e do favicon depois dele."""
    camadas: Camadas
    pasta: Path

    def desenhar_camadas(self) -> dict[str, Image.Image]:
        """O ícone completo e só o símbolo, desenhados no dobro do tamanho de trabalho."""
        imagens = {}
        for nome, caminhos in {"completo": self.camadas.placa + self.camadas.simbolo, "simbolo": self.camadas.simbolo}.items():
            (self.pasta / f"{nome}.svg").write_text(self.camadas.svg(caminhos), encoding="utf-8")
            imagens[nome] = desenhar(self.pasta / f"{nome}.svg", TAMANHO * 2)
        return imagens

    def gravar_entrada(self, imagens: dict[str, Image.Image]) -> Image.Image:
        """Grava o ícone padrão, o fundo e a frente do adaptativo, a silhueta e o manifesto; devolve o padrão (que vira o favicon)."""
        cor_placa = self.camadas.placa[1][0]
        padrao = recortar_quadrado(imagens["completo"], TAMANHO)
        padrao.save(self.pasta / "padrao.png")
        Image.new("RGBA", (TAMANHO, TAMANHO), cor_placa).save(self.pasta / "fundo.png")
        frente = primeiro_plano(imagens["simbolo"], TAMANHO)
        frente.save(self.pasta / "frente.png")
        silhueta(frente).save(self.pasta / "monocromatico.png")
        manifesto = {"default": "padrao.png", "bg_color": cor_placa, "android_bg": "fundo.png", "android_fg": "frente.png",
                     "android_fg_scale": 100, "android_monochrome": "monocromatico.png"}
        (self.pasta / "manifesto.json").write_text(json.dumps(manifesto), encoding="utf-8")
        return padrao

    def rodar_tauri(self) -> int:
        r = subprocess.run(["npx", "tauri", "icon", str(self.pasta / "manifesto.json")], cwd=RAIZ, capture_output=True, text=True)
        sys.stdout.write(r.stdout)
        if r.returncode != 0:
            sys.stderr.write(r.stderr)
        return r.returncode

    def acertar_ios_e_favicon(self, padrao: Image.Image) -> None:
        print(f"iOS sem canal alfa: {sem_alfa(RAIZ / 'src-tauri' / 'icons' / 'ios', self.camadas.placa[1][0])} arquivos")
        favicon = RAIZ / "static" / "favicon.png"
        padrao.resize((FAVICON, FAVICON), Image.LANCZOS).save(favicon, optimize=True)
        print(f"{favicon.relative_to(RAIZ)}: {FAVICON}x{FAVICON}")

    def executar(self) -> int:
        padrao = self.gravar_entrada(self.desenhar_camadas())
        codigo = self.rodar_tauri()
        if codigo == 0:
            self.acertar_ios_e_favicon(padrao)
        return codigo


def gerar(camadas: Camadas) -> int:
    """Desenha as camadas, roda o `tauri icon` e acerta o iOS e o favicon. Levanta ErroIcone se algo falhar."""
    with tempfile.TemporaryDirectory(prefix="bm-icones-") as t:
        return Geracao(camadas, Path(t)).executar()


def ler_fonte(fonte: Path) -> str:
    """O texto do SVG-fonte, depois de conferir que ele, o Inkscape e o `npx` existem."""
    if not fonte.is_file():
        raise ErroIcone(f"{fonte} não existe")
    ausentes = list(filterfalse(shutil.which, ("inkscape", "npx")))
    if ausentes:
        raise ErroIcone(f"falta o programa '{ausentes[0]}'")
    return fonte.read_text(encoding="utf-8")


def principal() -> int:
    fonte = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else FONTE
    codigo_do_erro = 2  # a entrada não serve
    try:
        camadas = separar_camadas(ler_fonte(fonte))
        codigo_do_erro = 1  # a geração falhou
        return gerar(camadas)
    except ErroIcone as e:
        print(f"erro: {e}", file=sys.stderr)
        return codigo_do_erro


if __name__ == "__main__":
    sys.exit(principal())
