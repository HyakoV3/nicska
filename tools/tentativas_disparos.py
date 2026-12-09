"""As medidas de cada disparo no relatório de tools/analisar-tentativas.py: pico, subida, saturação, cauda (eco) e nível relativo à mediana."""
from __future__ import annotations

import math
import statistics
from dataclasses import dataclass
from typing import NamedTuple, Sequence

from tentativas_medidas import Gravacao, db
from tentativas_sinal import js_round

JANELA_PICO_S = 0.02  # o pico de um tiro é procurado nos 20 ms depois do início
FRACAO_SUBIDA = 0.9  # a subida vai do início até o envelope chegar a 90% do pico
FRACAO_CAUDA = 0.1  # a cauda (eco) vai do pico até o envelope cair a 10% dele (−20 dB)
SATURACAO = 0.99  # |amostra| a partir da qual conta como saturada


@dataclass(frozen=True)
class _Disparo:
    """Um disparo: o início, o fim da procura do pico, o início do disparo seguinte (onde a cauda para), o limiar que venceu e a fração do tom."""

    ini: int
    fim_pico: int
    prox: int
    limiar: float
    tom: float

    def janela_do_pico(self) -> range:
        return range(self.ini, self.fim_pico)


class _Pico(NamedTuple):
    valor: float  # o pico do envelope
    i: int  # onde ele está
    i_sub: int  # onde o envelope chegou a 90% dele


def _pico(g: Gravacao, f: _Disparo) -> _Pico:
    trecho = g.env[f.ini:f.fim_pico] or [g.env[f.ini] if f.ini < len(g.env) else 0.0]
    pico = max(trecho)
    i_pico = f.ini + trecho.index(pico)
    alvo = FRACAO_SUBIDA * pico
    return _Pico(pico, i_pico, next((i for i in f.janela_do_pico() if g.env[i] >= alvo), i_pico))


def _amostras(g: Gravacao, f: _Disparo) -> tuple[float, int]:
    """(maior |amostra| e quantas saturaram) na janela do pico."""
    pico_amostra = max((abs(g.x[i]) for i in f.janela_do_pico()), default=0.0)
    return pico_amostra, sum(1 for i in f.janela_do_pico() if abs(g.x[i]) >= SATURACAO)


def _primeiro_abaixo(valores: Sequence[float], limiar: float) -> int | None:
    return next((k for k, v in enumerate(valores) if v < limiar), None)


def _margem(pico: float, limiar: float) -> float | None:
    """Quantas vezes o pico passou do limiar que o disparo venceu (perto de 1 = por pouco não foi contado)."""
    return round(pico / limiar, 2) if limiar > 0 else None


def _medir_disparo(g: Gravacao, f: _Disparo) -> dict:
    p = _pico(g, f)
    pico_amostra, saturadas = _amostras(g, f)
    cauda = _primeiro_abaixo(g.env[p.i:f.prox], FRACAO_CAUDA * p.valor)  # amostras do pico até cair a 10%; None se o disparo seguinte vier antes
    return {
        "s": round(f.ini / g.taxa, 4),
        "limiar": round(f.limiar, 4),
        "margem": _margem(p.valor, f.limiar),
        "tom": round(f.tom, 3),
        "pico_envelope": round(p.valor, 4),
        "pico_dbfs": db(p.valor),
        "pico_amostra": round(pico_amostra, 4),
        "saturadas": saturadas,
        "subida_ms": round((p.i_sub - f.ini) / g.taxa * 1000, 2),
        "cauda_ms": round(cauda / g.taxa * 1000, 1) if cauda is not None else None,
        "cauda_cortada": cauda is None,
    }


def _mediana_dos_picos(medidas: list[dict]) -> float:
    picos = [m["pico_envelope"] for m in medidas if m["pico_envelope"] > 0]
    return statistics.median(picos) if picos else 0.0


def _db_relativo(pico: float, mediana: float) -> float | None:
    return round(20 * math.log10(pico / mediana), 1) if mediana > 0 and pico > 0 else None


def _faixas(g: Gravacao, disparos: list[dict]) -> list[_Disparo]:
    janela = js_round(g.taxa * JANELA_PICO_S)
    proximos = [d["amostra"] for d in disparos[1:]] + [len(g.x)]
    return [_Disparo(d["amostra"], min(d["amostra"] + janela, prox, len(g.x)), prox, d["limiar"], d["tom"]) for d, prox in zip(disparos, proximos)]


def medir_disparos(g: Gravacao, disparos: list[dict]) -> list[dict]:
    """Pico, subida, saturação e cauda de cada disparo (a cauda para no disparo seguinte) e o nível dele em relação à mediana dos picos."""
    medidas = [_medir_disparo(g, f) for f in _faixas(g, disparos)]
    mediana = _mediana_dos_picos(medidas)
    for m in medidas:
        m["nivel_rel_db"] = _db_relativo(m["pico_envelope"], mediana)
    return medidas
