"""A conferência do release da tag (tools/release.py conferir): espera o release aparecer e confere APK, AAB, SHA256SUMS e o certificado."""

from __future__ import annotations

import argparse
import json
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from release_exec import RAIZ, rodar
from release_versao import conferir_soma, faltam_artefatos


def consultar_release(tag: str) -> dict | None:
    """O JSON do `gh release view` da tag, ou None se o release ainda não existe."""
    r = subprocess.run(["gh", "release", "view", tag, "--json", "assets,url"], cwd=RAIZ, capture_output=True, text=True, check=False)
    return json.loads(r.stdout) if r.returncode == 0 else None


def _tentar_o_release(args: argparse.Namespace) -> dict | None:
    """Uma tentativa: o JSON do release, ou None (depois de avisar e esperar o intervalo) se ele ainda não existe."""
    info = consultar_release(args.tag)
    if info is None:
        print(f"release {args.tag} ainda não existe; esperando {args.intervalo} s...")
        time.sleep(args.intervalo)
    return info


def esperar_release(args: argparse.Namespace) -> dict:
    """Espera o release da tag aparecer (ele sai só no fim do workflow) e devolve o seu JSON."""
    tentativas = (_tentar_o_release(args) for _ in range(args.tentativas))  # preguiçoso: para na primeira que acha
    info = next(filter(None, tentativas), None)
    if info is None:
        sys.exit(f"o release {args.tag} não apareceu: veja a execução em gh run list --workflow release.yml")
    return info


def baixar_e_conferir(tag: str, versao: str) -> list[str]:
    """Baixa os arquivos do release, confere as somas e, se houver apksigner, o certificado; devolve os problemas das somas."""
    with tempfile.TemporaryDirectory() as pasta:
        rodar("gh", "release", "download", tag, "--dir", pasta)
        problemas = conferir_soma(Path(pasta))
        apk = Path(pasta) / f"nicska-{versao}.apk"
        print(rodar("apksigner", "verify", "--print-certs", str(apk)).strip() if shutil.which("apksigner") else "apksigner não encontrado: o certificado não foi conferido (o release.yml já roda o `apksigner verify`).")
    return problemas


def cmd_conferir(args: argparse.Namespace) -> int:
    tag = args.tag
    versao = tag.removeprefix("v").split("-rc")[0]
    info = esperar_release(args)
    nomes = [a["name"] for a in info["assets"]]
    print(f"Release: {info['url']}\nArquivos: {', '.join(nomes)}")
    faltam = faltam_artefatos(nomes, versao)
    if faltam:
        sys.exit("faltam no release: " + ", ".join(faltam))
    problemas = baixar_e_conferir(tag, versao)
    if problemas:
        sys.exit("SHA256SUMS: " + "; ".join(problemas))
    print("APK, AAB e SHA256SUMS conferidos (as somas batem).")
    return 0
