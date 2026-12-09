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
"""
import json
import re
import shutil
import subprocess
import sys
import tempfile
from itertools import filterfalse
from pathlib import Path
from typing import NamedTuple

from PIL import Image

from icone_comum import abrir_rgba, centralizado, rente

RAIZ = Path(__file__).resolve().parent.parent
FONTE = RAIZ / "design" / "icone" / "icone.svg"
TAMANHO = 1024  # lado das imagens de trabalho
ZONA_SEGURA = 66 / 108  # diâmetro do círculo seguro do ícone adaptativo, em fração da tela (o sistema recorta o resto)
MARGEM_SEGURA = 0.93  # o símbolo ocupa 93% do círculo seguro, não 100%: sobra folga contra o recorte
LIMIAR_CLARO = 0.35  # luminância (0 a 1) a partir da qual um pixel entra na silhueta monocromática
FAVICON = 256
CAMINHO = re.compile(r'<path fill="(#[0-9a-fA-F]{6})" d="(.*?)"\s*/>', re.S)
# O desenho é só caminhos preenchidos; o resto é recusado, porque poderia fazer o Inkscape ler arquivo local ou rede: script, imagem, objeto
# estrangeiro, <use> e <style> (referências e @import), qualquer href (inclusive `xlink:href`), manipuladores de evento, entidades externas
# do DOCTYPE e url() que não seja só uma referência interna (#id). `\son...=` e não `on...=`: o cabeçalho XML tem `standalone="no"`, que
# termina em "one=".
PROIBIDO = re.compile(
    r"<(?:script|image|foreignObject|use|style)\b|(?:^|[\s:])href\s*=|\son[a-z]+\s*=|<!ENTITY|@import|url\(\s*[\"']?\s*[^#\s\"')]",
    re.I,
)


class ErroIcone(Exception):
    pass


class Camadas(NamedTuple):
    """O desenho separado: o cabeçalho do SVG, [(cor, d)] da placa (moldura e placa) e [(cor, d)] do símbolo."""
    cabecalho: str
    placa: list[tuple[str, str]]
    simbolo: list[tuple[str, str]]

    def svg(self, caminhos: list[tuple[str, str]]) -> str:
        return self.cabecalho + "".join(f'<path fill="{cor}" d="{d}"/>\n' for cor, d in caminhos) + "</svg>\n"


def limites_do_grupo(svg: str) -> tuple[int, int]:
    """Onde começa e onde termina (depois do </g>) o grupo de traços finos que vem logo depois do <svg ...>."""
    achou = re.search(r"<g[\s>/]", svg)
    if achou is None or "<svg" not in svg[: achou.start()]:
        raise ErroIcone("não achei o grupo de traços depois do <svg ...>: o arquivo não é o esperado")
    inicio = achou.start()
    if svg[svg.index(">", inicio) - 1] == "/":
        raise ErroIcone("o grupo de traços está autofechado (<g/>): o arquivo não é o esperado")
    fecha = svg.find("</g>", inicio)
    if fecha < 0:
        raise ErroIcone("o grupo de traços não fecha (</g>): o arquivo está truncado ou não é o esperado")
    return inicio, fecha + len("</g>")


def separar_camadas(svg: str) -> Camadas:
    """Confere a convenção do desenho, recusa SVG com conteúdo ativo e separa o cabeçalho, a placa e o símbolo."""
    if PROIBIDO.search(svg):
        raise ErroIcone("o SVG tem script, imagem, <use>, <style>, link, entidade externa ou url() externo: só desenho (caminhos) é aceito")
    inicio, fim_grupo = limites_do_grupo(svg)
    caminhos = CAMINHO.findall(svg[fim_grupo:])
    if len(caminhos) < 3:
        raise ErroIcone(f"esperava a moldura, a placa e o símbolo; achei {len(caminhos)} caminhos preenchidos")
    if caminhos[1][0].lower() == caminhos[0][0].lower():
        raise ErroIcone("os dois primeiros caminhos (moldura e placa) deviam ter cores diferentes")
    return Camadas(svg[:inicio], caminhos[:2], caminhos[2:])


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


def recortar_quadrado(img: Image.Image, lado: int) -> Image.Image:
    """Recorta rente ao conteúdo (alfa), completa para quadrado, centralizado, e reduz para `lado`."""
    conteudo = rente(img, 8)
    if conteudo is None:
        raise ErroIcone("a imagem está vazia")
    return centralizado(conteudo, max(conteudo.size)).resize((lado, lado), Image.LANCZOS)


def raio_maximo(img: Image.Image) -> float:
    """Distância, em pixels, do ponto opaco mais afastado do centro da imagem."""
    alfa = img.getchannel("A").tobytes()
    w, h = img.size
    cx, cy = (w - 1) / 2, (h - 1) / 2
    return max(((i % w - cx) ** 2 + (i // w - cy) ** 2 for i, a in enumerate(alfa) if a > 8), default=0.0) ** 0.5


def primeiro_plano(simbolo: Image.Image, lado: int) -> Image.Image:
    """O símbolo centralizado numa tela `lado` x `lado`, reduzido para caber no círculo seguro do ícone adaptativo."""
    conteudo = rente(simbolo, 8)
    if conteudo is None:
        raise ErroIcone("o símbolo está vazio")
    # O recorte tem o centro da caixa do símbolo no meio: o ponto opaco mais afastado desse centro (no tamanho original, antes de reduzir)
    # dá o fator para ele caber no raio alvo. Medir só depois de colar numa tela menor cortaria o símbolo e erraria o fator.
    fator = lado * ZONA_SEGURA / 2 * MARGEM_SEGURA / raio_maximo(conteudo)  # raio alvo / raio atual
    novo = (max(1, round(conteudo.width * fator)), max(1, round(conteudo.height * fator)))
    return centralizado(conteudo.resize(novo, Image.LANCZOS), lado)


def silhueta(img: Image.Image) -> Image.Image:
    """Preto onde a imagem é CLARA e opaca (creme, dourado); transparente onde é escura (azul) ou vazia. Só o alfa importa no Android."""
    rgba = img.convert("RGBA")
    dados = bytearray()
    for r, g, b, a in zip(*(iter(rgba.tobytes()),) * 4):
        luz = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
        dados += bytes((0, 0, 0, a if luz > LIMIAR_CLARO else 0))
    return Image.frombytes("RGBA", rgba.size, bytes(dados))


def sem_alfa(pasta: Path, cor: str) -> int:
    """Regrava como RGB (sem canal alfa) todo PNG da pasta, compondo sobre `cor`. A App Store recusa ícone com canal alfa, mesmo que opaco,
    e o `tauri icon` grava os do iOS em RGBA. Devolve quantos arquivos foram regravados."""
    arquivos = sorted(pasta.glob("*.png")) if pasta.is_dir() else []
    if not arquivos:
        raise ErroIcone(f"não achei PNG em {pasta}: o tauri icon não gerou os ícones do iOS?")
    for p in arquivos:
        img = abrir_rgba(p)
        Image.alpha_composite(Image.new("RGBA", img.size, cor), img).convert("RGB").save(p, optimize=True)
    return len(arquivos)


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
