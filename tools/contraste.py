#!/usr/bin/env python3
"""Confere o contraste (WCAG 2.2) dos tokens de cor de src/lib/tema.css.

Uso:  python3 tools/contraste.py            # imprime a tabela e falha (exit 1) se algum par reprovar
      python3 tools/contraste.py --markdown # tabela em Markdown (para docs/design-tokens.md)

Lê os tokens do próprio CSS, um conjunto por estilo (normal, titanio, telemetria; ver data-estilo). Em cada estilo há
o tema claro (um bloco) e o escuro (um bloco, [data-tema="escuro"]; o Automático vira data-tema="escuro" com o sistema
no escuro, pelo script de src/app.html e por src/lib/modos.ts, então não há cópia em @media (prefers-color-scheme)).

O modo "alto contraste" (I-06, :root[data-tema="alto-contraste"]) é uma paleta à parte, de um bloco só, que vale em
qualquer estilo. Ele é conferido com metas AAA (7:1 no texto e 4,5:1 nos componentes), mais rígidas que as do resto.
"""
import sys
from pathlib import Path

from contraste_css import ler_tokens, paletas_finais
from contraste_pares import PARES
from contraste_saida import SaidaMarkdown, SaidaTexto

CSS = Path(__file__).resolve().parent.parent / "src" / "lib" / "tema.css"


def luminancia(hex_):
    h = hex_.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255 for i in (0, 2, 4))
    f = lambda c: c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)


def razao(a, b):
    la, lb = sorted((luminancia(a), luminancia(b)), reverse=True)
    return (la + 0.05) / (lb + 0.05)


def meta_alto_contraste(minimo):
    """Meta do modo alto contraste (AAA): 7:1 onde o normal pede 4,5:1 (texto) e 4,5:1 onde pede 3:1 (componentes)."""
    return 7.0 if minimo >= 4.5 else 4.5


def par_aaa(par):
    """O par com a meta do modo alto contraste no lugar do mínimo."""
    return par._replace(minimo=meta_alto_contraste(par.minimo))


def medir(paleta, par):
    """(razão, passou) do par na paleta; razão None se falta um dos tokens (conta como falha)."""
    if par.fg not in paleta or par.bg not in paleta:
        return None, False
    r = razao(paleta[par.fg], paleta[par.bg])
    return r, r >= par.minimo


def token_faltando(paleta, par):
    return par.fg if par.fg not in paleta else par.bg


class Conferencia:
    """Confere os estilos e o alto contraste, imprimindo pela saída escolhida e contando os problemas."""

    def __init__(self, saida):
        self.saida, self.falhas = saida, 0

    def erro(self, mensagem):
        print(mensagem)
        self.falhas += 1

    def blocos(self, nome_estilo, est):
        """Um bloco escuro só, e o bloco claro."""
        if len(est["escuro"]) != 1:
            self.erro(f"ERRO ({nome_estilo}): o escuro precisa de exatamente um bloco [data-tema=\"escuro\"] (achei {len(est['escuro'])}).")
        if not est["claro"]:
            self.erro(f"ERRO ({nome_estilo}): falta o bloco claro.")

    def estilo(self, estilos, nome_estilo):
        self.blocos(nome_estilo, estilos[nome_estilo])
        paletas = tuple(zip(("claro", "escuro"), paletas_finais(estilos, nome_estilo)))
        self.saida.estilo(nome_estilo)
        for par in PARES:
            self.par(par, paletas)

    def par(self, par, paletas):
        medidas = [(nome, *medir(paleta, par)) for nome, paleta in paletas]
        self.falhas += sum(not ok for _, _, ok in medidas)
        self.saida.par(par, medidas)

    def alto_contraste(self, alto):
        """O modo alto contraste: uma paleta só, com metas AAA."""
        self.saida.alto_contraste()
        if not alto:
            self.erro("ERRO: falta o bloco :root[data-tema=\"alto-contraste\"].")
            return
        for par in PARES:
            self.par_alto(alto, par_aaa(par))

    def par_alto(self, alto, par):
        r, ok = medir(alto, par)
        if r is None:
            self.erro(f"ERRO (alto-contraste): falta o token {token_faltando(alto, par)}.")
            return
        self.falhas += not ok
        self.saida.par_alto(par, (r, ok))


def main():
    conferencia = Conferencia(SaidaMarkdown() if "--markdown" in sys.argv else SaidaTexto())
    estilos, alto = ler_tokens(CSS.read_text(encoding="utf-8"))
    if "normal" not in estilos:
        print("ERRO: falta o estilo normal (o :root padrão).")
        sys.exit(1)
    for nome in estilos:
        conferencia.estilo(estilos, nome)
    conferencia.alto_contraste(alto)
    conferencia.saida.resumo(conferencia.falhas)
    sys.exit(int(conferencia.falhas > 0))


if __name__ == "__main__":
    main()
