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
"""
import argparse
import csv
import json
import statistics
import sys
from dataclasses import dataclass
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


def percurso_pelo_nome(percursos: list[dict], nome: str) -> dict:
    achados = [p for p in percursos if p["nome"].lower() == nome.lower()]
    if not achados:
        raise SystemExit(f"percurso '{nome}' não está no backup (há: {', '.join(p['nome'] for p in percursos) or 'nenhum'})")
    return achados[0]


def unico_percurso(percursos: list[dict]) -> dict:
    if len(percursos) != 1:
        raise SystemExit("o backup tem mais de um percurso: use --percurso NOME (há: " + ", ".join(p["nome"] for p in percursos) + ")")
    return percursos[0]


def tentativas_do_percurso(backup: dict, nome: str | None) -> list[dict]:
    alvo = percurso_pelo_nome(backup["percursos"], nome) if nome else unico_percurso(backup["percursos"])
    return sorted((t for t in backup["tentativas"] if t["percurso_id"] == alvo["id"]), key=lambda t: (t["quando"], t["id"]))


@dataclass(frozen=True)
class Criterios:
    """Os dois critérios de aprovação (diferença máxima por disparo; porcentagem mínima de tentativas com a mesma contagem) e as contas deles."""
    tolerancia_ms: int = 10
    meta_contagem: float = 95.0

    def comparar(self, app: list[dict], linhas: list[dict]) -> list[dict]:
        """Uma entrada por linha do CSV: contagens, diferenças por disparo e se passou."""
        return [self.comparar_linha(app, l) for l in linhas]

    def comparar_linha(self, app: list[dict], linha: dict) -> dict:
        if not 1 <= linha["n"] <= len(app):
            return {**linha, "erro": f"não há tentativa {linha['n']} no app (há {len(app)})"}
        a, t = app[linha["n"] - 1]["disparos_ms"], linha["timer"]
        mesma = len(a) == len(t)
        difs = [x - y for x, y in zip(a, t)] if mesma else []
        return {**linha, "app": a, "mesma_contagem": mesma, "difs": difs, "dentro": mesma and all(abs(d) <= self.tolerancia_ms for d in difs)}

    def resumo(self, res: list[dict]) -> dict:
        validas = [r for r in res if "erro" not in r]
        return {**self.contagem(validas), **self.tempo(validas), "primeiro_por_grupo_ms": primeiro_por_grupo(validas)}

    def contagem(self, validas: list[dict]) -> dict:
        n = len(validas)
        iguais = sum(r["mesma_contagem"] for r in validas)
        pct = 100 * iguais / n if n else 0.0
        return {"tentativas": n, "contagem_igual": iguais, "contagem_pct": pct, "passa_contagem": n > 0 and pct >= self.meta_contagem}

    def tempo(self, validas: list[dict]) -> dict:
        todas = [abs(d) for r in validas for d in r["difs"]]
        maior = max(todas, default=None)
        dentro = sum(d <= self.tolerancia_ms for d in todas)
        return {"disparos_comparados": len(todas), "maior_dif_ms": maior, "dentro_da_tolerancia": dentro, "passa_tempo": maior is not None and maior <= self.tolerancia_ms}


def primeiro_por_grupo(validas: list[dict]) -> dict[str, float]:
    """Diferença média do 1º disparo (app − timer) por grupo, para a latência anulada; grupos na ordem em que aparecem."""
    por_grupo: dict[str, list[int]] = {}
    for r in [r for r in validas if r["app"] and r["timer"]]:
        por_grupo.setdefault(r["grupo"] or "-", []).append(r["app"][0] - r["timer"][0])
    return dict(zip(por_grupo, map(statistics.mean, por_grupo.values())))


def descricao_das_difs(x: dict) -> str:
    """'ok '/'!! ' (dentro ou fora da tolerância) e as diferenças; '?? ' e o que faltou ou sobrou se a contagem não bate."""
    if not x["mesma_contagem"]:
        return f"?? contagem diferente (faltou {max(0, len(x['timer']) - len(x['app']))}, sobrou {max(0, len(x['app']) - len(x['timer']))})"
    return ("ok " if x["dentro"] else "!! ") + " ".join(f"{d:+d}" for d in x["difs"])


def linha_da_tabela(x: dict) -> str:
    if "erro" in x:
        return f"{x['n']:>3} {x['grupo']:<10} {x['erro']}"
    return f"{x['n']:>3} {x['grupo']:<10} {len(x['timer']):>5} {len(x['app']):>5}  {descricao_das_difs(x)}"


def imprimir_tabela(res: list[dict]) -> None:
    print(f"{'n':>3} {'grupo':<10} {'timer':>5} {'app':>5}  diferenças por disparo (ms, app − timer)")
    for x in res:
        print(linha_da_tabela(x))


def imprimir_grupos(grupos: dict[str, float]) -> None:
    if len(grupos) <= 1:
        return
    print("1º disparo, diferença média (app − timer) por grupo:")
    for g, v in grupos.items():
        print(f"  {g:<12} {v:+.1f} ms")
    print(f"  entre grupos: {max(grupos.values()) - min(grupos.values()):.1f} ms (meta da latência anulada: até ~10 ms)")


def imprimir_resumo(r: dict, criterios: Criterios) -> None:
    print()
    print(f"Contagem igual: {r['contagem_igual']}/{r['tentativas']} ({r['contagem_pct']:.1f}%), meta {criterios.meta_contagem:g}%: {'PASSA' if r['passa_contagem'] else 'NÃO PASSA'}")
    if r["maior_dif_ms"] is not None:
        print(f"Tempo: {r['dentro_da_tolerancia']}/{r['disparos_comparados']} disparos dentro de ±{criterios.tolerancia_ms} ms, maior diferença {r['maior_dif_ms']} ms: {'PASSA' if r['passa_tempo'] else 'NÃO PASSA'}")
    imprimir_grupos(r["primeiro_por_grupo_ms"])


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
