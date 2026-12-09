#!/usr/bin/env python3
"""Leitura do backup do Nicska e do CSV do timer comercial, para o comparar-com-timer."""
import csv
from pathlib import Path


def ler_segundos(texto: str) -> list[int]:
    """'1,48 1.73' -> [1480, 1730] (ms, arredondado)."""
    return [round(float(t.replace(",", ".")) * 1000) for t in texto.split()]


def ler_linha(r: dict, onde: str) -> dict | None:
    """Uma linha do CSV como {n, grupo, timer}; None se faltar `n` ou `disparos_s`; número inválido encerra citando `onde`."""
    if not r.get("n") or not r.get("disparos_s"):
        return None
    try:
        return {"n": int(r["n"]), "grupo": (r.get("grupo") or "").strip(), "timer": ler_segundos(r["disparos_s"])}
    except ValueError as e:
        raise SystemExit(f"{onde}: {e}")


def ler_csv(caminho: Path) -> list[dict]:
    with caminho.open(newline="", encoding="utf-8") as f:
        linhas = [ler_linha(r, f"{caminho}, linha {i}") for i, r in enumerate(csv.DictReader(f, delimiter=";"), start=2)]
    return [l for l in linhas if l]


def nomes_dos_percursos(percursos: list[dict]) -> str:
    """'Bill Drill, El Presidente', ou 'nenhum' se a lista estiver vazia."""
    return ", ".join(p["nome"] for p in percursos) or "nenhum"


def percurso_pelo_nome(percursos: list[dict], nome: str) -> dict:
    achados = [p for p in percursos if p["nome"].lower() == nome.lower()]
    if achados:
        return achados[0]
    raise SystemExit(f"percurso '{nome}' não está no backup (há: {nomes_dos_percursos(percursos)})")


def unico_percurso(percursos: list[dict]) -> dict:
    if len(percursos) != 1:
        raise SystemExit("o backup tem mais de um percurso: use --percurso NOME (há: " + ", ".join(p["nome"] for p in percursos) + ")")
    return percursos[0]


def tentativas_do_percurso(backup: dict, nome: str | None) -> list[dict]:
    alvo = percurso_pelo_nome(backup["percursos"], nome) if nome else unico_percurso(backup["percursos"])
    return sorted((t for t in backup["tentativas"] if t["percurso_id"] == alvo["id"]), key=lambda t: (t["quando"], t["id"]))
