"""A lista de mudanças de uma versão (os commits desde a última tag), para o CHANGELOG.md. Usada pelo tools/bump.py."""

from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent

# Os tipos de commit (Conventional Commits) como seções do CHANGELOG, na ordem em que aparecem; o resto cai em "Outras mudanças".
SECOES = {"feat": "Novidades", "fix": "Correções", "perf": "Desempenho", "refactor": "Código", "docs": "Documentação", "test": "Testes", "ci": "Automação", "build": "Automação", "chore": "Manutenção"}
# Commits que não dizem nada a quem lê o CHANGELOG: o bump da versão e a linha da tabela de APKs.
RUIDO = re.compile(r"^(chore\(release\)|docs\(apk\))")
ASSUNTO = re.compile(r"^(?P<tipo>[a-z]+)(\([^)]*\))?!?: ")


def git(*args: str) -> str:
    """A saída do git, ou RuntimeError se ele falhar (um CHANGELOG sem a lista, em silêncio, é pior que parar e avisar)."""
    r = subprocess.run(["git", *args], cwd=RAIZ, capture_output=True, text=True, check=False, timeout=30)
    if r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)} falhou: {r.stderr.strip()}")
    return r.stdout


def ultima_tag(antiga: str) -> str | None:
    """A tag mais nova da versão que está saindo, ou None se não houver. A final (v0.3.14) vale mais que as candidatas (v0.3.14-rc15): `versionsort.suffix`."""
    tags = git("-c", "versionsort.suffix=-rc", "tag", "--list", f"v{antiga}", f"v{antiga}-rc*", "--sort=-v:refname").split()
    return tags[0] if tags else None


def assuntos_entre(de: str, ate: str) -> list[str]:
    """Os assuntos dos commits da main entre duas referências (`de` não entra, `ate` entra), sem o ruído (o bump e a linha da tabela de APKs)."""
    return [linha for linha in git("log", "--first-parent", "--format=%s", f"{de}..{ate}").splitlines() if linha.strip() and not RUIDO.match(linha)]


def assuntos_desde(antiga: str) -> list[str]:
    """Os assuntos dos commits da main depois da última tag da versão anterior (com as PRs em squash, um commit é uma PR).
    Sem tag não há de onde contar: avisa e devolve vazio (listar o histórico inteiro seria pior)."""
    tag = ultima_tag(antiga)
    if tag is None:
        print(f"Sem tag da versão {antiga}: a seção Mudanças do CHANGELOG não foi escrita (baixe as tags: git fetch --tags).", file=sys.stderr)
        return []
    return assuntos_entre(tag, "HEAD")


def secao_e_texto(assunto: str) -> tuple[str, str]:
    """A seção do CHANGELOG de um assunto de commit e o texto sem o prefixo `tipo(escopo): `."""
    m = ASSUNTO.match(assunto)
    if not m:
        return "Outras mudanças", assunto
    return SECOES.get(m["tipo"], "Outras mudanças"), assunto[m.end():]


ORDEM = [*dict.fromkeys(SECOES.values()), "Outras mudanças"]


def secoes(itens: list[tuple[str, str]]) -> list[str]:
    """Os blocos `#### Seção` com seus itens, na ordem das seções."""
    grupos: dict[str, list[str]] = {}
    for secao, texto in itens:
        grupos.setdefault(secao, []).append(texto)
    return [f"#### {nome}\n\n" + "\n".join(map("* {}".format, grupos[nome])) for nome in ORDEM if nome in grupos]


def lista(assuntos: list[str]) -> str:
    """O bloco "### Mudanças" do CHANGELOG: um item por commit, agrupado por tipo (Novidades primeiro), **sem cortar**: um marcador como "… e mais N" não é texto de changelog
    e escondia mudanças de quem lê o CHANGELOG e as notas do release (o revisor automático pegou isso no 0.3.42). Vazio se não há o que listar."""
    itens = sorted(map(secao_e_texto, assuntos), key=lambda x: ORDEM.index(x[0]))  # estável: dentro da seção, a ordem do git (a mais nova primeiro)
    blocos = secoes(itens)
    return "### Mudanças\n\n" + "\n\n".join(blocos) + "\n\n" if blocos else ""


# Os nomes das seções nos outros idiomas (as mensagens dos commits ficam em português).
IDIOMAS = {
    "Português": {},
    "English": {"Novidades": "New", "Correções": "Fixes", "Desempenho": "Performance", "Código": "Code", "Documentação": "Documentation", "Testes": "Tests", "Automação": "Automation", "Manutenção": "Maintenance", "Outras mudanças": "Other changes"},
    "Español": {"Novidades": "Novedades", "Correções": "Correcciones", "Desempenho": "Rendimiento", "Código": "Código", "Documentação": "Documentación", "Testes": "Pruebas", "Automação": "Automatización", "Manutenção": "Mantenimiento", "Outras mudanças": "Otros cambios"},
}


def notas_do_release(assuntos: list[str]) -> str:
    """As mudanças do release agrupadas pelo tipo do commit, com o nome da seção em português, inglês e espanhol. Vazio se não há o que listar."""
    itens = sorted(map(secao_e_texto, assuntos), key=lambda x: ORDEM.index(x[0]))
    grupos: dict[str, list[str]] = {}
    for secao, texto in itens:
        grupos.setdefault(secao, []).append(texto)
    if not grupos:
        return ""
    blocos = []
    for idioma, nomes in IDIOMAS.items():
        secoes_do_idioma = [f"#### {nomes.get(nome, nome)}\n\n" + "\n".join(map("* {}".format, grupos[nome])) for nome in ORDEM if nome in grupos]
        blocos.append(f"## {idioma}\n\n" + "\n\n".join(secoes_do_idioma))
    return "\n\n".join(blocos) + "\n"


def titulo_da_versao(texto: str, versao: str):
    """O título `## [versão]` do CHANGELOG (com a linha em branco que o segue), ou None."""
    return re.search(rf"^## \[{re.escape(versao)}\][^\r\n]*\r?\n(\r?\n)?", texto, flags=re.MULTILINE)


def _ponto_de_insercao(texto: str, nova: str) -> int | None:
    """Onde a lista entra (logo depois do título da versão); None se não há título (avisa) ou se a lista já está lá."""
    m = titulo_da_versao(texto, nova)
    if not m:
        print(f"CHANGELOG.md sem o título da versão {nova}: a seção Mudanças não foi escrita.", file=sys.stderr)
        return None
    return None if texto[m.end():].startswith("### Mudanças") else m.end()


def inserir(nova: str, bloco: str) -> None:
    """Põe a lista de mudanças logo abaixo do título da versão (antes do bloco do Tezcat), uma vez só."""
    caminho = RAIZ / "CHANGELOG.md"
    if not bloco or not caminho.exists():
        return
    texto = caminho.read_bytes().decode("utf-8")
    ponto = _ponto_de_insercao(texto, nova)
    if ponto is None:
        return
    quebra = "\r\n" if "\r\n" in texto else "\n"
    tmp = caminho.with_name(caminho.name + ".bump.tmp")
    try:
        tmp.write_bytes((texto[:ponto] + bloco.replace("\n", quebra) + texto[ponto:]).encode("utf-8"))
        os.replace(tmp, caminho)
    finally:
        tmp.unlink(missing_ok=True)


if __name__ == "__main__":
    args = sys.argv[1:]
    if args[:1] == ["--notas"] and len(args) == 3:  # tools/mudancas.py --notas <tag anterior> <tag nova>: o texto das notas do release (usado pelo release.yml)
        print(notas_do_release(assuntos_entre(args[1], args[2])), end="")
        sys.exit(0)
    sys.exit("uso: tools/mudancas.py --notas <tag anterior> <tag nova>   (o texto das notas do release, nos 3 idiomas)")
