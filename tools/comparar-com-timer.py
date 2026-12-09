#!/usr/bin/env python3
"""Compara as tentativas do Nicska com um timer comercial (critérios da seção 9 do roadmap, Etapa 7).

Uso:  python3 tools/comparar-com-timer.py backup.json timer.csv [--percurso NOME] [--tolerancia-ms 10] [--meta-contagem 95]

`backup.json` é o "Exportar backup" do app. `timer.csv` tem uma linha por tentativa, separada por ponto e vírgula, na ordem em que foram feitas:

    n;grupo;disparos_s
    1;celular;1,48 1,73 1,98 2,21
    2;bluetooth;1,50 1,75 2,00 2,24

`n` é a posição da tentativa no percurso, da mais antiga (1) para a mais nova; `grupo` é livre (celular, bluetooth, vizinho...) e serve para a
latência anulada; `disparos_s` são os tempos do timer comercial desde o apito, em segundos (vírgula ou ponto), separados por espaço.
Sai 0 se os dois critérios passam (mesma contagem em pelo menos 95% das tentativas; diferença de até 10 ms por disparo), 1 se não.

A leitura do backup/CSV fica em `comparar_timer_csv.py`, os critérios em `comparar_timer_criterios.py` e a saída em `comparar_timer_saida.py`.
"""
import argparse
import json
import sys
from pathlib import Path

from comparar_timer_criterios import Criterios
from comparar_timer_csv import ler_csv, ler_segundos, percurso_pelo_nome, tentativas_do_percurso, unico_percurso
from comparar_timer_saida import imprimir_resumo, imprimir_tabela

__all__ = ["Criterios", "ler_csv", "ler_segundos", "percurso_pelo_nome", "principal", "tentativas_do_percurso", "unico_percurso"]


def argumentos(argv: list[str] | None) -> argparse.Namespace:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("backup", type=Path)
    ap.add_argument("timer", type=Path)
    ap.add_argument("--percurso")
    ap.add_argument("--tolerancia-ms", type=int, default=10)
    ap.add_argument("--meta-contagem", type=float, default=95.0)
    return ap.parse_args(argv)


def principal(argv: list[str] | None = None) -> int:
    a = argumentos(argv)
    backup = json.loads(a.backup.read_text(encoding="utf-8"))
    if not str(backup.get("formato", "")).startswith("nicska-backup/"):
        raise SystemExit("não é um backup do Nicska (formato nicska-backup/1)")
    criterios = Criterios(a.tolerancia_ms, a.meta_contagem)
    res = criterios.comparar(tentativas_do_percurso(backup, a.percurso), ler_csv(a.timer))
    r = criterios.resumo(res)
    imprimir_tabela(res)
    imprimir_resumo(r, criterios)
    return 0 if r["passa_contagem"] and r["passa_tempo"] else 1


if __name__ == "__main__":
    sys.exit(principal())
