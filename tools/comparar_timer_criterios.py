#!/usr/bin/env python3
"""Os critérios de aprovação do comparar-com-timer e as contas deles."""
import statistics
from dataclasses import dataclass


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
        tentativa = app[linha["n"] - 1]["disparos_ms"]
        difs = _difs(tentativa, linha["timer"])
        return {**linha, "app": tentativa, "mesma_contagem": difs is not None, "difs": difs or [], "dentro": _dentro(difs, self.tolerancia_ms)}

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


def _difs(app: list[int], timer: list[int]) -> list[int] | None:
    """As diferenças por disparo (app − timer), ou None se a contagem não bate."""
    return [x - y for x, y in zip(app, timer)] if len(app) == len(timer) else None


def _dentro(difs: list[int] | None, tolerancia_ms: int) -> bool:
    return difs is not None and all(abs(d) <= tolerancia_ms for d in difs)


def primeiro_por_grupo(validas: list[dict]) -> dict[str, float]:
    """Diferença média do 1º disparo (app − timer) por grupo, para a latência anulada; grupos na ordem em que aparecem."""
    por_grupo: dict[str, list[int]] = {}
    for r in [r for r in validas if r["app"] and r["timer"]]:
        por_grupo.setdefault(r["grupo"] or "-", []).append(r["app"][0] - r["timer"][0])
    return dict(zip(por_grupo, map(statistics.mean, por_grupo.values())))
