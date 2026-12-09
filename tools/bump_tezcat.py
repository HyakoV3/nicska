"""O resumo do Tezcat no CHANGELOG.md, parte do tools/bump.py: o título da versão, a lista de mudanças e o `tzt --changelog-inject`."""

from __future__ import annotations

import re
import shutil
import subprocess
import sys
from datetime import date
from pathlib import Path

import mudancas

RAIZ = Path(__file__).resolve().parent.parent
TEMPO_DO_TZT = 600  # segundos
INSTALAR_TZT = "pipx install git+https://github.com/HyakoV3/tezcat.git"


def comando_do_tezcat(antiga: str, nova: str) -> list[str]:
    return ["tzt", ".", "--profile", "strict", "--no-baseline", "--changelog-inject", "--version", nova, "--prev-version", antiga, "--changelog-file", "CHANGELOG.md"]


def garantir_titulo_no_changelog(nova: str, hoje: str | None = None) -> None:
    """O `tzt --changelog-inject` só escreve o título `## [X.Y.Z] (data)` quando CHANGELOG.md não existe; num arquivo que já existe ele cola o
    bloco sem título. Por isso o título entra aqui, logo abaixo de `# Changelog`, se ainda não houver o desta versão."""
    caminho = RAIZ / "CHANGELOG.md"
    if not caminho.exists():
        return
    texto = caminho.read_bytes().decode("utf-8")
    if re.search(rf"^## \[{re.escape(nova)}\]", texto, flags=re.MULTILINE):
        return
    titulo = f"## [{nova}] ({hoje or date.today().isoformat()})"
    # Usa a mesma quebra de linha do arquivo (LF ou CRLF) e aceita uma ou duas quebras depois do cabeçalho.
    novo, n = re.subn(rf"^# Changelog(\r?\n)(?:\r?\n)?", lambda m: f"# Changelog{m[1]}{m[1]}{titulo}{m[1]}{m[1]}", texto, count=1, flags=re.MULTILINE)
    if n == 0:
        raise ValueError("CHANGELOG.md sem a linha '# Changelog' seguida de quebra de linha: o título da versão não foi inserido")
    caminho.write_bytes(novo.encode("utf-8"))


def resumo_do_tezcat(antiga: str, nova: str) -> int:
    """Injeta o bloco "Code Quality" do tzt em CHANGELOG.md (cria o arquivo se não existir). Devolve 0 se deu certo."""
    try:
        garantir_titulo_no_changelog(nova)
        mudancas.inserir(nova, mudancas.lista(mudancas.assuntos_desde(antiga)))
        return subprocess.run(comando_do_tezcat(antiga, nova), cwd=RAIZ, check=False, timeout=TEMPO_DO_TZT).returncode
    except subprocess.TimeoutExpired:
        print(f"O tzt passou de {TEMPO_DO_TZT} s e foi interrompido.", file=sys.stderr)
        return 124
    except (OSError, UnicodeDecodeError, ValueError, RuntimeError, subprocess.SubprocessError) as erro:
        print(f"Não deu para preparar o CHANGELOG ou rodar o tzt: {erro}", file=sys.stderr)
        return 2


def exigir_tzt(sem_tezcat: bool) -> None:
    if not sem_tezcat and shutil.which("tzt") is None:
        sys.exit(f"tzt não encontrado ({INSTALAR_TZT}). Nada foi gravado; instale, ou use --sem-tezcat.")
