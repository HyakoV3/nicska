#!/usr/bin/env python3
"""Confere os dicionários de tradução em src/lib/i18n/*.ts.

Uso:  python3 tools/verificar-traducoes.py     # sai com código 1 se achar algum problema

Verifica, tendo o português (pt.ts) como referência:
  - todo idioma tem exatamente as mesmas chaves (nenhuma faltando, nenhuma sobrando);
  - os parâmetros {entre chaves} de cada texto são os mesmos do português;
  - toda chave de plural ("plural.x.um", ".zero", ".dois", ".poucos", ".muitos") tem a forma ".outros".
O TypeScript já acusa chave faltando; este script cobre também parâmetros e plurais.
"""
import re
from pathlib import Path
from typing import NamedTuple

from relatorio import encerrar

PASTA = Path(__file__).resolve().parent.parent / "src" / "lib" / "i18n"
REFERENCIA = "pt"
SUFIXOS_PLURAL = ("zero", "um", "dois", "poucos", "muitos", "outros")
# Só arquivos cujo nome é um código de idioma (pt, es, en, pt-BR...); ignora index.svelte.ts etc.
CODIGO = re.compile(r"[a-z]{2,3}(-[A-Za-z0-9]+)?")


class Idioma(NamedTuple):
    codigo: str
    textos: dict


def ler(codigo):
    texto = (PASTA / f"{codigo}.ts").read_text(encoding="utf-8")
    return dict(re.findall(r'^\s*"?([\w.]+)"?:\s*"((?:[^"\\]|\\.)*)"', texto, re.M))


def parametros(texto):
    return sorted(re.findall(r"\{(\w+)\}", texto))


def chaves_diferentes(idioma, ref):
    """As chaves que faltam no idioma e as que ele tem a mais, em relação ao português."""
    c, d = idioma
    faltando = [f"{c}: falta a chave {k!r}" for k in sorted(set(ref) - set(d))]
    return faltando + [f"{c}: chave {k!r} não existe em {REFERENCIA}" for k in sorted(set(d) - set(ref))]


def parametros_diferentes(idioma, ref):
    """Os textos do idioma cujos parâmetros {entre chaves} não são os do português."""
    c, d = idioma
    return [f"{c}: {k!r} tem parâmetros {parametros(d[k])}, esperado {parametros(v)}" for k, v in ref.items() if parametros(v) != parametros(d.get(k, v))]


def plural(chave):
    """A base de uma chave de plural ("plural.tiro.um" dá "plural.tiro"), ou None se ela não é de plural."""
    base, _, sufixo = chave.rpartition(".")
    return base if chave.startswith("plural.") and sufixo in SUFIXOS_PLURAL else None


def bases_de_plural(chaves):
    return sorted(set(filter(None, map(plural, chaves))))


def plurais_sem_outros(idioma):
    """As chaves de plural do idioma que não têm a forma ".outros"."""
    c, d = idioma
    return [f"{c}: a chave de plural {b!r} não tem a forma '.outros'" for b in bases_de_plural(d) if f"{b}.outros" not in d]


def problemas_do_idioma(idioma, ref):
    """Os problemas de um idioma: chaves e parâmetros (só nos que não são a referência) e plurais."""
    if idioma.codigo == REFERENCIA:
        return plurais_sem_outros(idioma)
    return chaves_diferentes(idioma, ref) + parametros_diferentes(idioma, ref) + plurais_sem_outros(idioma)


def idiomas():
    codigos = sorted(p.stem for p in PASTA.glob("*.ts") if CODIGO.fullmatch(p.stem))
    return [Idioma(c, ler(c)) for c in codigos]


def resumo(todos, ref):
    return f"idiomas: {', '.join(i.codigo for i in todos)} | chaves em {REFERENCIA}: {len(ref)}"


def main():
    todos = idiomas()
    ref = {i.codigo: i.textos for i in todos}[REFERENCIA]
    print(resumo(todos, ref))
    encerrar([p for idioma in todos for p in problemas_do_idioma(idioma, ref)], "Traduções consistentes.")


if __name__ == "__main__":
    main()
