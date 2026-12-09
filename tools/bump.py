#!/usr/bin/env python3
"""Sobe a versão do app em todos os lugares que a citam e injeta o resumo do Tezcat no CHANGELOG.md.

    tools/bump.py 0.3.10            só MOSTRA o que mudaria (é o padrão: nada é gravado)
    tools/bump.py 0.3.10 --aplicar  grava: sobe a versão e registra a qualidade do código (tzt) em CHANGELOG.md (também vale --apply)
    tools/bump.py 0.3.10 --aplicar --sem-tezcat   sobe a versão, mas não roda o tzt (nem toca o CHANGELOG.md)

Os três lugares que o workflow de release confere (package.json, src-tauri/Cargo.toml, src-tauri/tauri.conf.json) mudam sempre juntos, com
os lockfiles e o "Estado (vX.Y.Z)" do README. NÃO mexe no que é histórico (tags, tabela de versões de docs/apk-de-teste.md, roadmaps): isso registra
o que existiu, e a linha da tabela leva o hash do commit, que só se sabe depois.

O resumo do Tezcat é o bloco condensado que o próprio `tzt --changelog-inject` gera (o mesmo dos outros projetos). Ver docs/release-e-apk-no-github.md.
"""

from __future__ import annotations

import argparse
import json
import os
import shutil
import sys
from pathlib import Path

from bump_regras import Regra, como_tupla, regras, trocar  # noqa: F401  (a API pública do bump)
from bump_tezcat import INSTALAR_TZT, comando_do_tezcat, exigir_tzt, resumo_do_tezcat  # noqa: F401

RAIZ = Path(__file__).resolve().parent.parent
Plano = dict[str, str]  # arquivo -> conteúdo novo
Versoes = tuple[str, str]  # (antiga, nova)


def versao_atual() -> str:
    try:
        versao = json.loads((RAIZ / "package.json").read_text(encoding="utf-8")).get("version")
    except (OSError, ValueError, AttributeError) as erro:
        sys.exit(f"package.json ilegível: {erro}")
    if not isinstance(versao, str):
        sys.exit('package.json sem campo "version" válido')
    return versao


def planejar(antiga: str, nova: str) -> Plano:
    """Todo o conteúdo novo, em memória: só se grava depois que TUDO deu certo (não deixa o repositório pela metade)."""
    return {r.arquivo: trocar((RAIZ / r.arquivo).read_bytes().decode("utf-8"), (r, nova)) for r in regras(antiga)}


def _escrever_temporarios(plano: Plano, temporarios: dict) -> None:
    """Escreve cada arquivo do plano em `.bump.tmp` e anota em `temporarios` (preenchido aos poucos, para a limpeza achar o que sobrou)."""
    for caminho, conteudo in plano.items():
        tmp = (RAIZ / caminho).with_name(Path(caminho).name + ".bump.tmp")
        tmp.write_bytes(conteudo.encode("utf-8"))
        temporarios[caminho] = tmp


def _apagar(temporarios) -> None:
    for tmp in temporarios:
        tmp.unlink(missing_ok=True)


def _trocar_pelos_temporarios(temporarios: dict) -> None:
    for caminho, tmp in temporarios.items():
        os.replace(tmp, RAIZ / caminho)


def gravar(plano: Plano) -> None:
    """Escreve tudo em `.bump.tmp` ao lado de cada arquivo e só então troca (os erros comuns, de permissão e de disco cheio, aparecem na
    primeira fase, antes de qualquer arquivo real mudar). Não converte quebras de linha: os bytes seguem como estavam."""
    temporarios: dict[str, Path] = {}
    try:
        _escrever_temporarios(plano, temporarios)
        _trocar_pelos_temporarios(temporarios)
    finally:
        _apagar(temporarios.values())


def argumentos() -> argparse.Namespace:
    ap = argparse.ArgumentParser(description="Sobe a versão do app e registra a qualidade do código (Tezcat).")
    ap.add_argument("versao", help="a nova versão, X.Y.Z (sem -rcN)")
    ap.add_argument("--aplicar", "--apply", action="store_true", help="grava as mudanças (sem isto só mostra o que mudaria)")
    ap.add_argument("--sem-tezcat", action="store_true", help="não roda o tzt nem toca o CHANGELOG.md")
    return ap.parse_args()


def conferir_ordem(antiga: str, nova: str) -> None:
    anterior = como_tupla(antiga, "package.json")
    if como_tupla(nova, "argumento") <= anterior:
        sys.exit(f"a nova versão ({nova}) tem de ser maior que a atual ({antiga}).")


def mostrar(plano: Plano, alvo: tuple) -> None:
    """Lista o que mudaria; `alvo` = (antiga, nova, sem_tezcat)."""
    antiga, nova, sem_tezcat = alvo
    extras = [] if sem_tezcat else ["CHANGELOG.md (tzt --changelog-inject)"]
    print(f"{antiga} -> {nova}: {len(plano) + len(extras)} arquivo(s)")
    for caminho in [*plano, *extras]:
        print(f"  {caminho}")
    if extras and shutil.which("tzt") is None:
        print(f"  ! tzt não encontrado: com --aplicar isto vai recusar ({INSTALAR_TZT}), ou use --sem-tezcat.")


def concluir(sem_tezcat: bool, versoes: Versoes) -> int:
    antiga, nova = versoes
    if not sem_tezcat and resumo_do_tezcat(antiga, nova) != 0:
        manual = " ".join(comando_do_tezcat(antiga, nova))
        print(f"A versão foi subida, mas o resumo do Tezcat falhou. Rode à mão: {manual}", file=sys.stderr)
        return 1
    print("\nFalta (não é automático): npm run check e npm test, a PR e o merge; depois a tag e o push da tag (a tag dispara o release):")
    print(f"git tag v{nova} && git push origin v{nova}. Ver docs/release-e-apk-no-github.md.")
    return 0


def main() -> int:
    args = argumentos()
    antiga, nova = versao_atual(), args.versao
    conferir_ordem(antiga, nova)
    plano = planejar(antiga, nova)
    mostrar(plano, (antiga, nova, args.sem_tezcat))
    if not args.aplicar:
        print("\nNada foi gravado (simulação). Para valer, acrescente --aplicar.")
        return 0
    exigir_tzt(args.sem_tezcat)
    gravar(plano)
    return concluir(args.sem_tezcat, (antiga, nova))


if __name__ == "__main__":
    sys.exit(main())
