"""Apoio dos testes de tools/: carregar um script pelo nome do arquivo (alguns têm hífen) e rodar o main() dele
guardando a saída e o código de saída."""

import contextlib
import importlib.util
import io
import tempfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent


def carregar(arquivo):
    """O módulo de tools/<arquivo> (ex.: "verificar-movimento.py")."""
    spec = importlib.util.spec_from_file_location(Path(arquivo).stem.replace("-", "_"), AQUI / arquivo)
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo


def pasta_temporaria(teste):
    """Uma pasta temporária apagada no fim do teste (o `enterContext` do unittest só existe a partir do Python 3.11)."""
    tmp = tempfile.TemporaryDirectory()
    teste.addCleanup(tmp.cleanup)
    return Path(tmp.name)


def codigo_de_saida(funcao):
    """O código do sys.exit() da função, ou None se ela terminou sem sair."""
    try:
        funcao()
    except SystemExit as e:
        return e.code
    return None


def rodar_main(modulo):
    """(saída, código de saída) do main() do módulo."""
    saida = io.StringIO()
    with contextlib.redirect_stdout(saida):
        codigo = codigo_de_saida(modulo.main)
    return saida.getvalue(), codigo
