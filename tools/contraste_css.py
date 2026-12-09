"""A leitura dos tokens de cor de src/lib/tema.css para o tools/contraste.py: os blocos de cada estilo (claro e
escuro), o bloco do alto contraste e a paleta final de cada estilo na ordem da cascata."""

import re

ALTO_CONTRASTE = re.compile(r':root\[data-tema="alto-contraste"\]')
TOKEN = re.compile(r"--([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;")


def tokens_do_bloco(texto, inicio):
    """Os tokens de cor do bloco que abre em `inicio`; vazio se ele contém outros blocos (ex.: @media)."""
    fim = texto.find("}", inicio)
    prox_abre = texto.find("{", inicio)
    if prox_abre != -1 and prox_abre < fim:
        return {}
    return dict(TOKEN.findall(texto[inicio:fim]))


class LeitorDeTokens:
    """Percorre o CSS bloco a bloco, com a pilha dos seletores abertos, separando os tokens por estilo e tema."""

    def __init__(self, texto):
        self.texto, self.estilos, self.alto, self.pilha = texto, {}, {}, []

    def passo(self, m):
        if m.group(0) == "}":
            self.pilha.pop()
            return
        self.pilha.append(m.group(1).strip())
        self.guardar(tokens_do_bloco(self.texto, m.end()))

    def guardar(self, tokens):
        if not tokens:
            return
        # O bloco do alto contraste é UM bloco próprio: o que o identifica é o seletor ser exatamente
        # :root[data-tema="alto-contraste"].
        if ALTO_CONTRASTE.fullmatch(self.pilha[-1]):
            self.alto.update(tokens)
            return
        self.guardar_no_estilo(tokens, " ".join(self.pilha))

    def guardar_no_estilo(self, tokens, contexto):
        achado = re.search(r'data-estilo="([\w-]+)"', contexto)
        estilo = self.estilos.setdefault(achado.group(1) if achado else "normal", {"claro": {}, "escuro": []})
        if 'data-tema="escuro"' in contexto:
            estilo["escuro"].append(tokens)
            return
        estilo["claro"].update(tokens)


def ler_tokens(texto):
    """Devolve ({estilo: {"claro": {...}, "escuro": [{...}]}}, {tokens do alto contraste}) percorrendo o CSS.

    O estilo vem de [data-estilo="x"] no seletor (sem ele, é o "normal"). O escuro de cada estilo é um bloco só, em
    [data-tema="escuro"]."""
    leitor = LeitorDeTokens(re.sub(r"/\*.*?\*/", "", texto, flags=re.S))
    for m in re.finditer(r"([^{};]*)\{|\}", leitor.texto):
        leitor.passo(m)
    return leitor.estilos, leitor.alto


def primeiro_escuro(est):
    return est["escuro"][0] if est["escuro"] else {}


def paletas_finais(estilos, nome_estilo):
    """As paletas (claro, escuro) que a pessoa vê num estilo, na ordem real da cascata do CSS.

    Cada estilo só redefine o que muda; o resto vem do normal (o :root padrão). No escuro, o bloco claro do estilo
    (:root[data-estilo], especificidade igual à do escuro base e escrito depois) também vale e vence o escuro base; só
    então o escuro do estilo (mais específico) vence o claro. Ou seja: escuro base < claro do estilo < escuro do estilo.
    Se o escuro de um estilo omitir um token, o que a pessoa vê é o valor claro do estilo, e é esse que precisa ser
    conferido."""
    est, base = estilos[nome_estilo], estilos["normal"]
    if nome_estilo == "normal":
        return est["claro"], primeiro_escuro(est)
    return {**base["claro"], **est["claro"]}, {**primeiro_escuro(base), **est["claro"], **primeiro_escuro(est)}
