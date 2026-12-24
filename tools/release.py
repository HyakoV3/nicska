#!/usr/bin/env python3
"""Comando de linha de comando para o bump e a tag do release: sugere a versão pelos commits, abre a PR de release e, depois do merge, cria a tag.

    tools/release.py preparar [X.Y.Z] [--aplicar]   sugere a versão (Conventional Commits) e mostra o que faria; com --aplicar, abre a branch e a PR
    tools/release.py tag [--rc] [--aplicar]         depois do merge e do CI da main: sugere o `vX.Y.Z` (com --rc, `vX.Y.Z-rcN`, pré-lançamento) e, com --aplicar, cria e envia a tag
    tools/release.py conferir TAG                   espera o release da tag e confere APK, AAB, SHA256SUMS (e o certificado, se houver apksigner)

TUDO é simulação por padrão: grava, abre PR, cria tag só com `--aplicar` (ou `--apply`). Usa o `gh` já autenticado e o `tools/bump.py`
(que sobe a versão nos arquivos). Sem co-autoria nos commits e nas PRs deste repositório. A tag só nasce na `main`, no commit do bump, com
o CI da `main` verde nas 3 verificações do ci.yml: o comando confere antes, para a tag não nascer sem o portão.
Ver docs/release-e-apk-no-github.md.
"""

from __future__ import annotations

import argparse
import sys

from release_conferir import cmd_conferir
from release_preparar import cmd_preparar, corpo_da_pr  # noqa: F401
from release_tag import cmd_tag


def argumentos(argv: list[str] | None = None) -> argparse.Namespace:
    ap = argparse.ArgumentParser(description="Bump e tag do release por linha de comando (simulação por padrão).")
    sub = ap.add_subparsers(dest="comando", required=True)
    p = sub.add_parser("preparar", help="sugere a versão e abre a PR de release")
    p.add_argument("versao", nargs="?", help="X.Y.Z; sem isto vale a sugerida pelos commits")
    p.add_argument("--sem-tezcat", action="store_true")
    t = sub.add_parser("tag", help="cria e envia a tag vX.Y.Z na main (com --rc, vX.Y.Z-rcN, pré-lançamento)")
    t.add_argument("--rc", action="store_true", help="candidata (vX.Y.Z-rcN): o release sai como pré-lançamento")
    c = sub.add_parser("conferir", help="confere os arquivos do release")
    c.add_argument("tag")
    c.add_argument("--tentativas", type=int, default=60)
    c.add_argument("--intervalo", type=int, default=60)
    for filho in (p, t):
        filho.add_argument("--aplicar", "--apply", action="store_true", help="faz de verdade (sem isto só mostra)")
    return ap.parse_args(argv)


def main() -> int:
    args = argumentos()
    return {"preparar": cmd_preparar, "tag": cmd_tag, "conferir": cmd_conferir}[args.comando](args)


if __name__ == "__main__":
    sys.exit(main())
