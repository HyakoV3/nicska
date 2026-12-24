"""Parte pura do tools/release.py (I-42): escolha da versão, do -rcN, do título e do comando da PR e as conferências do release, sem tocar em git nem gh."""

from __future__ import annotations

import hashlib
import re
from pathlib import Path

import bump
import mudancas

# As 3 verificações do ci.yml que têm que estar verdes no commit da tag (o release.yml, por si, não olha o CI: esta regra é do script).
CHECKS = ["App (tipos, testes e verificadores)", "Timer num Chrome de verdade", "Rust (src-tauri)"]
TAG_RC = re.compile(r"^v\d+\.\d+\.\d+-rc(\d+)$")
TIPOS_DE_PATCH = {"feat", "fix", "perf"}  # no 0.x o feat também sobe só o patch, como se faz hoje
Commit = tuple[str, str]  # (assunto, corpo)
# Regras de versão em ordem: (vale?, nova versão, motivo). `vale` recebe (maior, quebrou, tipos); a nova versão recebe (maior, menor).
REGRAS_DE_VERSAO = [
    (lambda maior, quebrou, tipos: maior >= 1 and quebrou, lambda maior, menor: f"{maior + 1}.0.0", "mudança incompatível (! ou BREAKING CHANGE)"),
    (lambda maior, quebrou, tipos: maior == 0 and quebrou, lambda maior, menor: f"0.{menor + 1}.0", "mudança incompatível no 0.x sobe o menor"),
    (lambda maior, quebrou, tipos: maior >= 1 and "feat" in tipos, lambda maior, menor: f"{maior}.{menor + 1}.0", "há feat"),
]


def quebra_de_compatibilidade(commit: Commit) -> bool:
    assunto, corpo = commit
    m = mudancas.ASSUNTO.match(assunto)
    return bool(m and "!" in assunto[: m.end()]) or bool(re.search(r"^BREAKING[ -]CHANGE:", corpo, flags=re.MULTILINE))


def _tipos_dos_commits(commits: list[Commit]) -> set[str]:
    """Os tipos (feat, fix, docs...) dos assuntos dos commits; "" onde o assunto não segue o padrão."""
    return {(mudancas.ASSUNTO.match(a) or {"tipo": ""})["tipo"] for a, _ in commits}


def proxima_versao(atual: str, commits: list[Commit]) -> tuple[str, str] | None:
    """(versão sugerida, motivo), ou None se não há commit a lançar.
    >= 1.0: `!` ou BREAKING CHANGE sobe o maior, `feat` o menor, o resto o patch. No 0.x: `!` sobe o menor e todo o resto (feat, fix, perf, docs...)
    sobe só o patch, como se faz hoje."""
    if not commits:
        return None
    maior, menor, patch = bump.como_tupla(atual, "package.json")
    quebrou = any(map(quebra_de_compatibilidade, commits))
    tipos = _tipos_dos_commits(commits)
    achada = next(((nova(maior, menor), motivo) for vale, nova, motivo in REGRAS_DE_VERSAO if vale(maior, quebrou, tipos)), None)
    return achada or _sugestao_de_patch((maior, menor, patch), tipos)


def _sugestao_de_patch(versao: tuple, tipos: set[str]) -> tuple[str, str]:
    """Sem mudança incompatível (nem feat a partir do 1.0), sobe só o patch; o motivo diz o que há. `versao` é (maior, menor, patch)."""
    maior, menor, patch = versao
    motivo = "há " + "/".join(sorted(tipos & TIPOS_DE_PATCH)) if tipos & TIPOS_DE_PATCH else "só mudanças menores (docs, chore, ci...)"
    return f"{maior}.{menor}.{patch + 1}", motivo + (" (no 0.x o feat sobe só o patch)" if maior == 0 and "feat" in tipos else "")


def proximo_rc(tags: list[str]) -> int:
    """O próximo N do `-rcN`: o contador é global (não reinicia a cada versão), então vale o maior N de todas as tags + 1."""
    numeros = [int(m[1]) for t in tags if (m := TAG_RC.match(t))]
    return max(numeros, default=0) + 1


def version_code(versao: str) -> int:
    """A conta do Tauri para o `versionCode` do Android: maior * 1.000.000 + menor * 1.000 + patch (0.3.36 vira 3036)."""
    a, b, c = bump.como_tupla(versao, "versão")
    return a * 1_000_000 + b * 1_000 + c


def titulo_da_pr(versao: str) -> str:
    return f"chore(release): versão {versao} com o CHANGELOG e o resultado do Tezcat"


def comando_da_pr(versao: str, corpo: str) -> list[str]:
    """`gh pr create` (o assignee e a etiqueta entram depois, pela API: o `gh pr edit` falha com o aviso de Projects classic). O corpo não leva co-autoria nem "Generated with"."""
    return ["gh", "pr", "create", "--title", titulo_da_pr(versao), "--body", corpo]


def comandos_de_marcacao(url_da_pr: str, login: str) -> list[list[str]]:
    """Assignee (o dono da conta do gh) e a etiqueta `chore` (o bump é chore), pela API de issues. O repositório e o número saem da URL da PR."""
    repo, numero = url_da_pr.removeprefix("https://github.com/").split("/pull/")
    base = f"repos/{repo}/issues/{numero}"
    return [["gh", "api", "-X", "POST", f"{base}/assignees", "-f", f"assignees[]={login}"], ["gh", "api", "-X", "POST", f"{base}/labels", "-f", "labels[]=chore"]]


def checks_que_faltam(saida: str) -> list[str]:
    """`saida`: linhas `conclusão<TAB>nome` dos check-runs (como o release.yml lê). Devolve as verificações obrigatórias que não passaram."""
    passou = {linha.split("\t", 1)[1] for linha in saida.splitlines() if linha.startswith("success\t")}
    return list(filter(lambda c: c not in passou, CHECKS))


def nome_da_tag(versao: str, rc: int | None) -> str:
    return f"v{versao}" if rc is None else f"v{versao}-rc{rc}"


def _problema_da_linha(pasta: Path, linha: str) -> str | None:
    """O problema de uma linha do SHA256SUMS (arquivo que falta ou soma que não bate), ou None se está certa ou vazia."""
    soma, _, nome = linha.partition("  ")
    nome = nome.strip().lstrip("*")
    if not nome:
        return None
    alvo = pasta / nome
    if not alvo.is_file():
        return f"{nome}: listado no SHA256SUMS, mas não baixado"
    if hashlib.sha256(alvo.read_bytes()).hexdigest() != soma:
        return f"{nome}: a soma não bate"
    return None


def conferir_soma(pasta: Path) -> list[str]:
    """Os problemas do SHA256SUMS: arquivo que falta ou cuja soma não bate. Vazio = tudo certo."""
    achados = [_problema_da_linha(pasta, linha) for linha in (pasta / "SHA256SUMS").read_text(encoding="utf-8").splitlines()]
    return [p for p in achados if p]


def faltam_artefatos(nomes: list[str], versao: str) -> list[str]:
    esperados = [f"nicska-{versao}.apk", f"nicska-{versao}.aab", "SHA256SUMS"]
    return [e for e in esperados if e not in nomes]
