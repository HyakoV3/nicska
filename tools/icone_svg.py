#!/usr/bin/env python3
"""A leitura e a separação das camadas do SVG do ícone do app (parte pura, sem Inkscape)."""
import re
from typing import NamedTuple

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
