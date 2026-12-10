#!/usr/bin/env python3
"""Preenche o histórico do CHANGELOG.md: cada versão antiga que tem tag e não está nele ganha o título, a lista de mudanças e o bloco "Code Quality" do Tezcat.

    tools/changelog_historico.py            só MOSTRA o que entraria (é o padrão: nada é gravado)
    tools/changelog_historico.py --aplicar  grava no fim do CHANGELOG.md (as versões antigas vão abaixo das novas)

O bloco do Tezcat de cada versão é medido NAQUELE commit (a tag é extraída para uma pasta temporária e o `tzt` roda lá, perfil strict, sem baseline), com o `tzt` e a
régua de hoje: mostra como o código estava, não o que o Tezcat dizia na época. Precisa do `tzt` e das tags (`git fetch --tags`). Faz parte de tools/bump.py, que cuida das
versões novas.
"""

from __future__ import annotations

import re
import shutil
import subprocess
import sys

import mudancas
from bump_tezcat import INSTALAR_TZT
from historico_tezcat import Versao, bloco_do_tezcat

TAG = re.compile(r"^v(\d+)\.(\d+)\.(\d+)(?:-rc\d+)?$")
PRIMEIRA = "#### Novidades\n\n* primeira versão pública\n\n"


def como_tupla(numero: str) -> tuple[int, ...]:
    return tuple(int(p) for p in numero.split("."))


def numeros_com_tag() -> list[str]:
    """Os números X.Y.Z que têm tag (final ou -rcN), do mais antigo para o mais novo."""
    achados = {".".join(m.groups()[:3]) for m in map(TAG.match, mudancas.git("tag", "--list", "v*").split()) if m}
    return sorted(achados, key=como_tupla)


def numeros_do_changelog() -> set[str]:
    caminho = mudancas.RAIZ / "CHANGELOG.md"
    texto = caminho.read_bytes().decode("utf-8") if caminho.exists() else ""
    return set(re.findall(r"^## \[(\d+\.\d+\.\d+)\]", texto, flags=re.MULTILINE))


def uma_versao(numero: str, de: str | None) -> Versao:
    """A tag mais nova da versão, a data dela e a tag da versão de baixo (`de` é o número da anterior, se houver)."""
    tag = mudancas.ultima_tag(numero)
    data = mudancas.git("log", "-1", "--format=%as", tag).strip()
    return Versao(numero, tag, data, mudancas.ultima_tag(de) if de else None)


def versoes_a_preencher() -> list[Versao]:
    """As versões com tag que faltam no CHANGELOG, da mais nova para a mais antiga (é a ordem em que entram, abaixo das que já estão)."""
    numeros = numeros_com_tag()
    tem = numeros_do_changelog()
    anteriores = dict(zip(numeros, [None, *numeros]))
    return [uma_versao(n, anteriores[n]) for n in reversed(numeros) if n not in tem]


def lista_de(v: Versao) -> str:
    """O bloco "### Mudanças" da versão (os commits da main desde a tag da anterior); a primeira não tem de onde contar."""
    if v.anterior is None:
        return "### Mudanças\n\n" + PRIMEIRA
    return mudancas.lista(mudancas.assuntos_entre(v.anterior, v.tag))


def secao(v: Versao, bloco: str | None) -> str:
    """A seção da versão no CHANGELOG: título, lista de mudanças e o bloco do Tezcat."""
    return f"## [{v.numero}] ({v.data})\n\n{lista_de(v)}{bloco or ''}\n"


def acrescentar(texto: str) -> None:
    caminho = mudancas.RAIZ / "CHANGELOG.md"
    atual = caminho.read_bytes().decode("utf-8") if caminho.exists() else "# Changelog\n\n"
    caminho.write_bytes((atual.rstrip("\n") + "\n\n" + texto).encode("utf-8"))


def descrever(v: Versao) -> None:
    print(f"{v.numero} ({v.tag}, {v.data}): {lista_de(v).count(chr(10) + '* ')} item(ns)")


def mensagem_final(aplicar: bool, n: int) -> str:
    if not n:
        return "Nada a preencher."
    return "Gravado." if aplicar else "Nada foi gravado (simulação). Para valer, acrescente --aplicar."


def preencher(aplicar: bool) -> int:
    """Devolve quantas versões entraram (ou entrariam). Sem `aplicar` não roda o tzt (leva alguns minutos) e só lista."""
    versoes = versoes_a_preencher()
    list(map(descrever, versoes))
    if aplicar:
        list(map(lambda v: acrescentar(secao(v, bloco_do_tezcat(v))), versoes))
    print(mensagem_final(aplicar, len(versoes)))
    return len(versoes)


def main() -> int:
    argumentos = set(sys.argv[1:])
    if argumentos - {"--aplicar", "--apply"}:
        sys.exit("uso: tools/changelog_historico.py [--aplicar]")
    aplicar = bool(argumentos)
    if aplicar and shutil.which("tzt") is None:
        sys.exit(f"tzt não encontrado ({INSTALAR_TZT}). Nada foi gravado.")
    try:
        preencher(aplicar)
    except (RuntimeError, subprocess.SubprocessError) as erro:
        sys.exit(str(erro))
    return 0


if __name__ == "__main__":
    sys.exit(main())
