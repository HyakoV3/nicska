"""A tag do release (tools/release.py tag): sugere o `vX.Y.Z` (ou o `vX.Y.Z-rcN` com --rc, que o release vira pré-lançamento), confere o CI da main e, com --aplicar, cria e envia a tag."""

from __future__ import annotations

import argparse
import sys

import bump
from release_exec import conferir_na_main_atualizada, rodar
from release_versao import checks_que_faltam, nome_da_tag, proximo_rc, titulo_da_pr, version_code


def conferir_portao(sha: str) -> None:
    repo = rodar("gh", "repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner").strip()
    saida = rodar("gh", "api", "--paginate", f"repos/{repo}/commits/{sha}/check-runs?per_page=100", "--jq", '.check_runs[] | [.conclusion, .name] | @tsv')
    faltam = checks_que_faltam(saida)
    if faltam:
        sys.exit("o CI da main ainda não passou neste commit (a tag sairia sem o portão): " + "; ".join(faltam))


def avisar_se_nao_for_o_bump(sha: str, versao: str) -> None:
    assunto = rodar("git", "log", "-1", "--format=%s").strip()
    if not assunto.startswith(titulo_da_pr(versao)):
        print(f"! o commit {sha[:8]} ({assunto}) não é o do bump da {versao}: a tag costuma sair no commit do bump (ou no que veio depois, se já está na main).")


def escolher_tag(versao: str, candidata: bool) -> tuple[str, int | None]:
    """A tag a criar e o número do `-rcN` (None na final); para se a tag já existe."""
    rc = proximo_rc(rodar("git", "tag", "--list", "v*").split()) if candidata else None
    tag = nome_da_tag(versao, rc)
    if rodar("git", "tag", "--list", tag).strip():
        sys.exit(f"a tag {tag} já existe.")
    return tag, rc


def cmd_tag(args: argparse.Namespace) -> int:
    conferir_na_main_atualizada()
    versao = bump.versao_atual()
    sha = rodar("git", "rev-parse", "HEAD").strip()
    avisar_se_nao_for_o_bump(sha, versao)
    tag, rc = escolher_tag(versao, args.rc)
    print(f"Tag sugerida: {tag} em {sha[:8]} (versionCode {version_code(versao)}){' (pré-lançamento)' * (rc is not None)}")
    if not args.aplicar:
        print("Nada foi criado (simulação). Para valer, acrescente --aplicar (só com o CI da main verde no commit do bump).")
        return 0
    conferir_portao(sha)
    rodar("git", "tag", "-a", tag, "-m", f"Versão {versao}" + f" (candidata {rc})" * (rc is not None))
    rodar("git", "push", "origin", tag)
    print(f"Tag {tag} enviada. Acompanhe: tools/release.py conferir {tag}")
    return 0
