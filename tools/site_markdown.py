"""O Markdown mínimo que o tools/gerar-site.py converte em HTML (a política de privacidade): títulos # e ##,
listas "- ", separador ---, parágrafos, e dentro da linha negrito, código e links."""

import html
import re
from itertools import groupby

TITULOS = {"#": "h1", "##": "h2"}


def inline(s):
    """O Markdown de dentro da linha: negrito, código e links (o resto dos asteriscos some)."""
    s = html.escape(s)
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"`(.+?)`", r"<code>\1</code>", s)
    s = re.sub(r"\[(.+?)\]\((https?://[^)]+)\)", r'<a href="\2" rel="noopener">\1</a>', s)
    s = re.sub(r"&lt;(https?://[^&]+)&gt;", r'<a href="\1" rel="noopener">\1</a>', s)
    s = re.sub(r"&lt;([\w.+-]+@[\w.-]+)&gt;", r'<a href="mailto:\1">\1</a>', s)
    return s.replace("*", "")


def titulo_html(linha):
    """O título (# ou ##) da linha, ou None se ela não é título."""
    marca, espaco, resto = linha.partition(" ")
    tag = espaco and TITULOS.get(marca)
    return f"<{tag}>{inline(resto)}</{tag}>" if tag else None


def bloco_html(linha):
    """Uma linha fora de lista: título, separador, parágrafo ou nada (linha em branco)."""
    if linha.strip() == "---":
        return "<hr>"
    return titulo_html(linha) or (f"<p>{inline(linha)}</p>" if linha.strip() else None)


def lista_html(linhas):
    return ["<ul>", *(f"<li>{inline(linha[2:])}</li>" for linha in linhas), "</ul>"]


def trecho_html(e_lista, linhas):
    """Um trecho de linhas seguidas: uma lista inteira, ou os títulos, separadores e parágrafos (sem as linhas em branco)."""
    return lista_html(linhas) if e_lista else list(filter(None, map(bloco_html, linhas)))


def md_para_html(md):
    """O HTML do Markdown, uma tag por linha; linhas "- " seguidas viram uma lista só."""
    trechos = groupby(md.splitlines(), key=lambda linha: linha.startswith("- "))
    return "\n".join(h for e_lista, linhas in trechos for h in trecho_html(e_lista, linhas))
