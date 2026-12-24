"""A PR do bump (tools/release.py preparar): sugere a versão pelos commits, mostra o plano e, com --aplicar, abre a branch e a PR."""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys

import bump
import mudancas
from release_exec import RAIZ, conferir_arvore_limpa, conferir_na_main_atualizada, rodar
from release_versao import Commit, comando_da_pr, comandos_de_marcacao, proxima_versao, titulo_da_pr, version_code


def commits_desde(tag: str) -> list[Commit]:
    """Os commits da main depois da tag (assunto e corpo), sem o ruído (o bump e a linha da tabela de APKs)."""
    bruto = rodar("git", "log", "--first-parent", "--format=%s%x1f%b%x1e", f"{tag}..HEAD")
    pares = [tuple(item.strip("\n").split("\x1f", 1)) for item in bruto.split("\x1e") if item.strip()]
    return list(filter(lambda par: not mudancas.RUIDO.match(par[0]), pares))


def corpo_da_pr(versao: str, assuntos: list[str]) -> str:
    notas = mudancas.lista(assuntos)
    return (
        f"Sobe o app para a **{versao}** (`versionCode` {version_code(versao)}) com `tools/bump.py` ({len(bump.regras(bump.versao_atual()))} arquivos) e o resumo do Tezcat no `CHANGELOG.md`.\n\n"
        f"{notas}## Como conferir\n\n"
        "- As três versões (`package.json`, `Cargo.toml` e `tauri.conf.json`) batem e o `Cargo.lock` está em dia (`cargo metadata --locked`): o `tools/release.py` já conferiu.\n"
        "- Depois do merge e do CI da `main` no commit do bump: `tools/release.py tag` (a tag dispara o release).\n"
    )


def mostrar_plano(situacao: tuple, args: argparse.Namespace) -> tuple[str, str]:
    """Imprime a versão sugerida, o plano do bump e a PR; devolve a versão escolhida e o corpo da PR. `situacao` = (atual, tag, commits)."""
    atual, tag, commits = situacao
    sugestao = proxima_versao(atual, commits)
    versao = args.versao or sugestao[0]
    bump.conferir_ordem(atual, versao)
    print(f"Versão atual {atual}, última tag {tag}, {len(commits)} commit(s) desde então.")
    if sugestao:
        print(f"Sugerida: {sugestao[0]} ({sugestao[1]})" + ("" if args.versao in (None, sugestao[0]) else f"; você pediu {versao}"))
    print(f"versionCode: {version_code(versao)}\n")
    bump.mostrar(bump.planejar(atual, versao), (atual, versao, args.sem_tezcat))
    corpo = corpo_da_pr(versao, [a for a, _ in commits])
    print(f"\nBranch: chore/release-{versao}\nPR: {titulo_da_pr(versao)}  (assignee você, etiqueta chore, sem co-autoria)\n\n{corpo}")
    return versao, corpo


def cmd_preparar(args: argparse.Namespace) -> int:
    atual = bump.versao_atual()
    tag = mudancas.ultima_tag(atual)
    if tag is None:
        sys.exit(f"sem tag da versão {atual} para contar os commits (git fetch --tags).")
    commits = commits_desde(tag)
    sugestao = proxima_versao(atual, commits)
    if sugestao is None and not args.versao:
        sys.exit(f"nenhum commit depois de {tag}: nada a lançar.")
    plano = mostrar_plano((atual, tag, commits), args)
    if not args.aplicar:
        print("Nada foi gravado (simulação). Para valer, acrescente --aplicar.")
        return 0
    return aplicar_preparo(plano, args.sem_tezcat)


def versoes_dos_arquivos() -> dict[str, str | None]:
    """A versão que cada arquivo do app declara (None se o Cargo.toml não tem a linha `version`)."""
    cargo = re.search(r'^version = "(.*)"', (RAIZ / "src-tauri" / "Cargo.toml").read_text(encoding="utf-8"), flags=re.MULTILINE)
    return {
        "package.json": json.loads((RAIZ / "package.json").read_text(encoding="utf-8"))["version"],
        "tauri.conf.json": json.loads((RAIZ / "src-tauri" / "tauri.conf.json").read_text(encoding="utf-8"))["version"],
        "Cargo.toml": cargo[1] if cargo else None,
    }


def conferir_versoes(versao: str) -> None:
    """As três versões do app (package.json, tauri.conf.json e Cargo.toml) têm que ser a `versao`: a mesma conferência do release.yml, antes de abrir a PR."""
    erradas = {nome: v for nome, v in versoes_dos_arquivos().items() if v != versao}
    if erradas:
        sys.exit(f"as versões não batem com {versao}: {erradas}")


def _rodar_o_bump(versao: str, sem_tezcat: bool) -> None:
    """Roda o tools/bump.py na branch nova e confere que as três versões batem e que o Cargo.lock está em dia."""
    extra = ["--sem-tezcat"] if sem_tezcat else []
    if subprocess.run([sys.executable, str(RAIZ / "tools" / "bump.py"), versao, "--aplicar", *extra], cwd=RAIZ, check=False).returncode != 0:
        sys.exit(f"o bump falhou: a branch chore/release-{versao} ficou com o que foi gravado; confira com git status.")
    conferir_versoes(versao)
    rodar("cargo", "metadata", "--locked", "--format-version", "1", "--manifest-path", "src-tauri/Cargo.toml")


def _commitar_e_abrir_a_pr(versao: str, corpo: str) -> None:
    rodar("git", "add", "-A")
    rodar("git", "commit", "-m", titulo_da_pr(versao))
    rodar("git", "push", "-u", "origin", f"chore/release-{versao}")
    url = rodar(*comando_da_pr(versao, corpo)).strip().splitlines()[-1]
    print(url)
    login = rodar("gh", "api", "user", "--jq", ".login").strip()
    for cmd in comandos_de_marcacao(url, login):
        rodar(*cmd)


def aplicar_preparo(plano: tuple, sem_tezcat: bool) -> int:
    """Abre a branch e a PR do bump; `plano` é (versão, corpo da PR), como o mostrar_plano devolve."""
    versao, corpo = plano
    conferir_arvore_limpa()
    conferir_na_main_atualizada()
    bump.exigir_tzt(sem_tezcat)
    rodar("git", "switch", "-c", f"chore/release-{versao}")
    _rodar_o_bump(versao, sem_tezcat)
    _commitar_e_abrir_a_pr(versao, corpo)
    print("\nEspere o CI e o merge (squash). Depois: git switch main && git pull && tools/release.py tag")
    return 0
