"""O que o tools/release.py e seus módulos dividem: rodar um comando na raiz do repositório e as conferências do git."""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent


def rodar(*cmd: str, check: bool = True) -> str:
    """Roda um comando na raiz do repositório e devolve a saída; com `check`, para com a mensagem do erro."""
    r = subprocess.run(cmd, cwd=RAIZ, capture_output=True, text=True, check=False, timeout=600)
    if check and r.returncode != 0:
        sys.exit(f"{' '.join(cmd)} falhou: {(r.stderr or r.stdout).strip()}")
    return r.stdout


def conferir_arvore_limpa() -> None:
    if rodar("git", "status", "--porcelain").strip():
        sys.exit("a árvore de trabalho tem mudanças não commitadas: limpe antes (nada foi gravado).")


def conferir_na_main_atualizada() -> None:
    rodar("git", "fetch", "--tags", "--quiet", "origin")
    if rodar("git", "rev-parse", "HEAD").strip() != rodar("git", "rev-parse", "origin/main").strip():
        sys.exit("o HEAD não é o origin/main: faça o bump a partir da main atualizada (nada foi gravado).")
