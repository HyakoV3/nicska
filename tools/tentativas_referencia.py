"""A referência de tools/analisar-tentativas.py: o gabarito em CSV, o documento exportado pelo app e o casamento dos disparos detectados com eles."""
from __future__ import annotations

import csv
import itertools
import json
from dataclasses import dataclass
from pathlib import Path
from typing import NamedTuple

from tentativas_medidas import ms_do_disparo
from tentativas_sinal import js_round


class Casamento(NamedTuple):
    """Índices dos pares (detectado, referência), dos perdidos da referência e dos extras detectados."""

    pares: list[tuple[int, int]]
    perdidos: list[int]
    extras: list[int]


def splits(ms: list[int]) -> list[int]:
    return [b - a for a, b in zip(ms, ms[1:])]


@dataclass(frozen=True)
class Referencia:
    """Os disparos de referência (ms desde o apito), de onde vieram ("gabarito" ou "app") e a distância máxima para casar um detectado."""

    disparos_ms: list[int]
    fonte: str | None = None
    tolerancia_ms: int = 20

    def resumo(self, casamento: Casamento, diferencas: list[int]) -> dict:
        return {
            "fonte": self.fonte,
            "disparos_ms": self.disparos_ms,
            "tolerancia_ms": self.tolerancia_ms,
            "casados": len(casamento.pares),
            "diferencas_ms": diferencas,
            "maior_diferenca_ms": max((abs(d) for d in diferencas), default=None),
            "perdidos_ms": [self.disparos_ms[j] for j in casamento.perdidos],
            "menor_split_real_ms": min(splits(self.disparos_ms)) if len(self.disparos_ms) > 1 else None,
        }


class _Guloso:
    """Casa pares em ordem de distância, cada índice usado uma vez."""

    def __init__(self) -> None:
        self.usados_d: set[int] = set()
        self.usados_r: set[int] = set()
        self.pares: list[tuple[int, int]] = []

    def tentar(self, i: int, j: int) -> None:
        if i in self.usados_d or j in self.usados_r:
            return
        self.usados_d.add(i)
        self.usados_r.add(j)
        self.pares.append((i, j))


def _fora(n: int, usados: set[int]) -> list[int]:
    return [k for k in range(n) if k not in usados]


def _distancia(par: tuple) -> tuple[int, int, int]:
    """((i, detectado), (j, referência)) -> (distância, i, j)."""
    (i, d), (j, r) = par
    return abs(d - r), i, j


def casar(detectados_ms: list[int], ref: Referencia) -> Casamento:
    """Casa cada disparo de referência com o detectado mais perto (dentro da tolerância, cada um usado uma vez)."""
    distancias = map(_distancia, itertools.product(enumerate(detectados_ms), enumerate(ref.disparos_ms)))
    guloso = _Guloso()
    for _, i, j in sorted(c for c in distancias if c[0] <= ref.tolerancia_ms):
        guloso.tentar(i, j)
    guloso.pares.sort()
    return Casamento(guloso.pares, _fora(len(ref.disparos_ms), guloso.usados_r), _fora(len(detectados_ms), guloso.usados_d))


def vizinho(m: dict) -> dict:
    """Um disparo que não é do atirador: tempo, nível relativo e pico."""
    return {"ms": ms_do_disparo(m), "nivel_rel_db": m["nivel_rel_db"], "pico_dbfs": m["pico_dbfs"]}


def comparar(disparos: list[dict], ref: Referencia) -> dict:
    """O resumo do casamento com a referência; o que o detector achou e ela não tem é ruído alheio: o nível deles é o "nível dos vizinhos"."""
    ms = [ms_do_disparo(m) for m in disparos]
    c = casar(ms, ref)
    diferencas = [ms[i] - ref.disparos_ms[j] for i, j in c.pares]
    return {"referencia": ref.resumo(c, diferencas), "vizinhos": [vizinho(disparos[i]) for i in c.extras], "vizinhos_por": "referencia"}


# --- Entradas ------------------------------------------------------------------------------------------------------------------------------------

def tentativas_do_documento(caminho: Path) -> list[dict]:
    doc = json.loads(caminho.read_text(encoding="utf-8-sig"))
    formato = str(doc.get("formato", ""))
    if not (formato.startswith("nicska/") or formato.startswith("nicska-backup/")):
        raise ValueError(f"{caminho}: não é um documento do Nicska (nicska/1 ou nicska-backup/1)")
    return list(doc.get("tentativas") or [])


def resumo_do_documento(t: dict) -> dict:
    """O relatório de uma tentativa sem áudio: só o que o app guardou."""
    ms = list(t.get("disparos_ms") or [])
    sp = splits(ms)
    return {"arquivo": t.get("id", "?"), "so_documento": True, "tentativa": {"id": t.get("id"), "data": t.get("data")},
            "disparos_ms": ms, "splits_ms": sp, "menor_split_ms": min(sp) if sp else None}


def ler_segundos(texto: str) -> list[int]:
    return [js_round(float(t.replace(",", ".")) * 1000) for t in texto.split()]


def _segundos_da_linha(linha: dict, onde: str) -> list[int]:
    try:
        return ler_segundos(linha.get("disparos_s") or "")
    except ValueError as e:
        raise SystemExit(f"{onde}: {e}")


def ler_gabarito(caminho: Path) -> dict[str, list[int]]:
    with caminho.open(newline="", encoding="utf-8-sig") as f:
        linhas = enumerate(csv.DictReader(f, delimiter=";"), start=2)
        return {Path(r["arquivo"].strip()).name: _segundos_da_linha(r, f"{caminho}, linha {i}") for i, r in linhas if r.get("arquivo")}
