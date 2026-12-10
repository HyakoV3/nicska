"""A parte do tools/changelog_historico.py que mede o Tezcat NUMA TAG: extrai a tag para uma pasta temporária, roda o `tzt --changelog-inject` lá e devolve o bloco "Code Quality"."""

from __future__ import annotations

import subprocess
import sys
import tempfile
from pathlib import Path
from typing import NamedTuple

import mudancas
from bump_tezcat import TEMPO_DO_TZT

MARCA_DO_TEZCAT = "<!-- tezcat:"


class Versao(NamedTuple):
    """Uma versão com tag: o número, a tag mais nova dela (a final vale mais que a rc), a data e a tag da versão de baixo."""

    numero: str
    tag: str
    data: str
    anterior: str | None


def extrair(tag: str, pasta: Path) -> None:
    """Põe o conteúdo da tag em `pasta` (sem o .git: é o que o Tezcat vai ler)."""
    pacote = pasta / "tag.tar"
    mudancas.git("archive", "--format=tar", "-o", str(pacote), tag)
    subprocess.run(["tar", "-xf", str(pacote), "-C", str(pasta)], check=True, timeout=120)
    pacote.unlink()


def comando_do_tezcat(v: Versao) -> list[str]:
    anterior = v.anterior.removeprefix("v") if v.anterior else v.numero
    return ["tzt", ".", "--profile", "strict", "--no-baseline", "--changelog-inject", "--version", v.numero, "--prev-version", anterior, "--changelog-file", "CHANGELOG.md"]


def bloco_do_tezcat(v: Versao) -> str | None:
    """O bloco "Code Quality" medido no commit da tag, ou None se o tzt falhou (a versão entra sem ele, com aviso)."""
    with tempfile.TemporaryDirectory(prefix="nk-historico-") as t:
        pasta = Path(t)
        extrair(v.tag, pasta)
        (pasta / "CHANGELOG.md").write_text(f"# Changelog\n\n## [{v.numero}] ({v.data})\n\n", encoding="utf-8")
        rodou = subprocess.run(comando_do_tezcat(v), cwd=pasta, check=False, capture_output=True, timeout=TEMPO_DO_TZT)
        texto = (pasta / "CHANGELOG.md").read_text(encoding="utf-8")
    inicio = texto.find(MARCA_DO_TEZCAT)
    if rodou.returncode != 0 or inicio < 0:
        print(f"  ! sem o bloco do Tezcat em {v.tag}: o tzt saiu com {rodou.returncode}", file=sys.stderr)
        return None
    return texto[inicio:].rstrip("\n") + "\n"
