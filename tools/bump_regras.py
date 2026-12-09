"""As regras de troca de versão do tools/bump.py: o X.Y.Z estrito e onde a versão aparece em cada arquivo (sem tocar em disco)."""

from __future__ import annotations

import re
import sys
from dataclasses import dataclass

# X.Y.Z estrito: sem zeros à esquerda (Cargo e semver os recusam), só dígitos ASCII, sem sufixo.
SEMVER = re.compile(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)", re.ASCII)
# `\r?\n`: o checkout pode vir com CRLF (Windows); os arquivos são lidos e gravados byte a byte, sem converter a quebra de linha.
QL = r"\r?\n"


def como_tupla(versao: str, origem: str) -> tuple[int, int, int]:
    m = SEMVER.fullmatch(versao)
    if not m:
        sys.exit(f"{origem}: versão inválida {versao!r} (use X.Y.Z, sem zeros à esquerda e sem o sufixo -rcN: o sufixo vai só na tag)")
    return int(m[1]), int(m[2]), int(m[3])


@dataclass(frozen=True)
class Regra:
    """Onde a versão aparece num arquivo: o padrão (com dois grupos, antes e depois da versão) e quantas vezes tem de achar."""

    arquivo: str
    padrao: str
    esperado: int = 1


def trocar(texto: str, troca: tuple) -> str:
    """Troca a versão, exigindo exatamente `esperado` ocorrências: se o arquivo mudou de forma, melhor parar que errar calado. `troca` = (regra, nova)."""
    regra, nova = troca
    resultado, n = re.subn(regra.padrao, rf"\g<1>{nova}\g<2>", texto, flags=re.MULTILINE)
    if n != regra.esperado:
        sys.exit(f"{regra.arquivo}: esperava {regra.esperado} ocorrência(s) de {regra.padrao!r}, achei {n}. Ajuste o script ou o arquivo.")
    return resultado


def regras(antiga: str) -> list[Regra]:
    """Cada padrão se ancora no nome do pacote: outras dependências podem ter a mesma versão do app (o `windows-version` do Cargo.lock também está em 0.1.7), e `version` solto casaria com elas."""
    a = re.escape(antiga)
    return [
        Regra("package.json", rf'^(  "version": "){a}(")'),
        Regra("package-lock.json", rf'("name": "nicska",{QL}[ ]+"version": "){a}(")', 2),
        Regra("src-tauri/Cargo.toml", rf'(\[package\]{QL}name = "nicska"{QL}version = "){a}(")'),
        Regra("src-tauri/tauri.conf.json", rf'^(  "version": "){a}(")'),
        Regra("src-tauri/Cargo.lock", rf'(name = "nicska"{QL}version = "){a}(")'),
        Regra("README.md", rf"(\*\*Estado \(v){a}(\):\*\*)"),
    ]
