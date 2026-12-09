#!/usr/bin/env python3
"""Confere que o movimento do app respeita "reduzir movimento" (prefers-reduced-motion).

Uso:  python3 tools/verificar-movimento.py     # sai com código 1 se achar algum problema

Regras (veja src/lib/movimento.css):
  1. Em src/lib/movimento.css, tudo que se move (animation, transform, @keyframes) tem de estar dentro de um bloco
     @media (prefers-reduced-motion: no-preference).
  2. Em movimento.css, toda transition tem de usar var(--duracao) (que vira 0 com movimento reduzido) ou estar
     dentro do bloco no-preference.
  3. Fora de movimento.css não pode haver animation, transition, transform nem @keyframes, exceto nos arquivos da
     lista PERMITIDOS, e só se o próprio arquivo tiver uma regra prefers-reduced-motion.
"""
import re
from pathlib import Path

from relatorio import encerrar

RAIZ = Path(__file__).resolve().parent.parent
SRC = RAIZ / "src"
MOVIMENTO = SRC / "lib" / "movimento.css"
PERMITIDOS = {SRC / "lib" / "Estado.svelte"}  # indicador de carregamento, com a sua própria proteção
# (?<![-\w]) evita falsos positivos como "text-transform" (maiúsculas) e "-webkit-transition".
PADRAO = re.compile(r"(@keyframes\b|(?<![-\w])(animation|transition|transform)\s*:)")
SE_MOVE = re.compile(r"(@keyframes\b|(?<![-\w])(animation|transform)\s*:)")
COMENTARIO = re.compile(r"/\*.*?\*/|<!--.*?-->", re.S)


def sem_comentarios(texto):
    """Troca comentários por espaços (mantém posições e números de linha)."""
    return COMENTARIO.sub(lambda m: re.sub(r"[^\n]", " ", m.group(0)), texto)


class _Leitor:
    """Percorre o CSS guardando os blocos abertos; `ultimo` marca onde começa o cabeçalho do próximo bloco."""

    def __init__(self, css):
        self.css, self.pilha, self.res, self.ultimo = css, [], [], 0

    def abre(self, i):
        cab = self.css[self.ultimo:i].split("}")[-1].split(";")[-1].strip()
        self.pilha.append((i, cab))

    def fecha(self, i):
        ini, cab = self.pilha.pop()
        self.res.append((ini, i, cab))

    def declaracao(self, _i):
        pass


def blocos(css):
    """Lista de (inicio, fim, cabecalho) de cada bloco { ... }."""
    leitor = _Leitor(css)
    acoes = {"{": leitor.abre, "}": leitor.fecha, ";": leitor.declaracao}
    for m in re.finditer(r"[{};]", css):
        acoes[m.group(0)](m.start())
        leitor.ultimo = m.end()
    return leitor.res


def dentro_de_sem_reduzir(pos, lista):
    return any(ini < pos < fim and "prefers-reduced-motion: no-preference" in cab for ini, fim, cab in lista)


def numero_da_linha(texto, pos):
    return texto.count("\n", 0, pos) + 1


def transition_com_duracao(css, pos):
    valor = re.match(r"transition\s*:([^;]*);", css[pos:], re.S)
    return bool(valor) and "var(--duracao)" in valor.group(1)


class MovimentoCss:
    """O movimento.css (sem comentários) e os seus blocos, para julgar cada achado de PADRAO."""

    def __init__(self, css):
        self.css, self.lista = css, blocos(css)

    def problema(self, m):
        """A mensagem do achado `m`, ou None se ele está certo (no bloco no-preference, ou transition com a duração)."""
        if dentro_de_sem_reduzir(m.start(), self.lista):
            return None
        linha = numero_da_linha(self.css, m.start())
        if SE_MOVE.match(m.group(0)):
            return f"movimento.css:{linha}: '{m.group(0).strip()}' fora de @media (prefers-reduced-motion: no-preference)"
        return self.problema_de_transition(m, linha)

    def problema_de_transition(self, m, linha):
        if transition_com_duracao(self.css, m.start()):
            return None
        return f"movimento.css:{linha}: transition sem var(--duracao) e fora do bloco no-preference"


def verificar_movimento_css(css):
    movimento = MovimentoCss(css)
    problemas = map(movimento.problema, PADRAO.finditer(css))
    return [p for p in problemas if p]


def problemas_de_movimento_css():
    if not MOVIMENTO.exists():
        return ["falta src/lib/movimento.css"]
    return verificar_movimento_css(sem_comentarios(MOVIMENTO.read_text(encoding="utf-8")))


def problemas_fora_de_movimento_css(arq):
    """Movimento num arquivo fora de movimento.css (os PERMITIDOS passam se tiverem a sua regra prefers-reduced-motion)."""
    texto = sem_comentarios(arq.read_text(encoding="utf-8"))
    if arq in PERMITIDOS and "prefers-reduced-motion" in texto:
        return []
    rel = arq.relative_to(RAIZ)
    return [f"{rel}:{numero_da_linha(texto, m.start())}: '{m.group(0).strip()}' fora de movimento.css" for m in PADRAO.finditer(texto)]


def arquivos_do_app():
    todos = sorted(list(SRC.rglob("*.svelte")) + list(SRC.rglob("*.css")) + list(SRC.rglob("*.ts")))
    return [arq for arq in todos if arq != MOVIMENTO]


def main():
    problemas = problemas_de_movimento_css() + [p for arq in arquivos_do_app() for p in problemas_fora_de_movimento_css(arq)]
    permitidos = ", ".join(str(p.relative_to(RAIZ)) for p in PERMITIDOS)
    print(f"verificados: movimento.css + {len(list(SRC.rglob('*.svelte')))} componentes (permitidos: {permitidos})")
    encerrar(problemas, "Movimento consistente: tudo que se move respeita 'reduzir movimento'.")


if __name__ == "__main__":
    main()
