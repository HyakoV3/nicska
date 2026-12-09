"""As medidas do relatório de tools/analisar-tentativas.py: a gravação analisada e o apito (fração do tom, frequência real, duração). As dos
disparos estão em tentativas_disparos.py. São só desta ferramenta: não mudam o que o detector conta."""
from __future__ import annotations

import math
import statistics
from dataclasses import dataclass
from typing import Sequence

from tentativas_sinal import DURACAO_APITO_S, FRACAO_TOM, JANELA_TOM_S, PASSO_TOM_S, Janela, fracao_de_tom, goertzel, js_round

SUSPEITO_VIZINHO_DB = -10.0  # sem gabarito, um disparo 10 dB abaixo da mediana dos picos é suspeito de ser de outra baia
VARREDURA_HZ = (1000, 5000, 10)  # varredura do Goertzel para achar a frequência real do apito


@dataclass(frozen=True)
class Gravacao:
    """O áudio de uma tentativa, o envelope que o detector calculou e a frequência do apito procurada."""

    x: Sequence[float]
    env: Sequence[float]
    taxa: int
    frequencia_apito: float

    def janela(self, ini: int, fim: int) -> Janela:
        return Janela(self.x, ini, fim, self.taxa)

    def fracao_de_tom(self, ini: int, fim: int) -> float:
        return fracao_de_tom(self.janela(ini, fim), self.frequencia_apito)


def db(v: float | None) -> float | None:
    """dBFS (0 dB = fundo de escala); None para zero (ou sem valor)."""
    return round(20 * math.log10(v), 1) if v is not None and v > 0 else None


def ms_do_disparo(m: dict) -> int:
    """O tempo do disparo em ms desde o apito, ou desde o início do arquivo quando não houve apito (`ms` é None)."""
    return m["ms"] if m["ms"] is not None else js_round(m["s"] * 1000)


# --- Apito ---------------------------------------------------------------------------------------------------------------------------------------

def _duracao_do_tom(g: Gravacao, inicio: int) -> float:
    """Janelas de 20 ms a cada 2,5 ms, desde o início, enquanto a fração do tom fica acima do limiar do detector."""
    janela = js_round(g.taxa * JANELA_TOM_S)
    passo = max(1, js_round(g.taxa * PASSO_TOM_S))
    i = inicio
    while i + janela <= len(g.x) and g.fracao_de_tom(i, i + janela) >= FRACAO_TOM:
        i += passo
    return (i - inicio + janela) / g.taxa if i > inicio else 0.0


def _fracoes_do_tom(g: Gravacao, inicio: int) -> list[float]:
    """A fração do tom como o detector a vê: janelas de 20 ms (bins de ~50 Hz) ao longo do apito. Uma janela só de 0,5 s teria bins de 2 Hz e
    um tom 10 Hz fora da frequência pareceria não estar lá."""
    janela = js_round(g.taxa * JANELA_TOM_S)
    passo = max(1, js_round(g.taxa * PASSO_TOM_S))
    fim = min(len(g.x), inicio + js_round(g.taxa * DURACAO_APITO_S))
    inicios = range(inicio, max(inicio + 1, fim - janela + 1), passo * 4)
    return [g.fracao_de_tom(i, i + janela) for i in inicios if i + janela <= len(g.x)]


def _frequencia_medida(g: Gravacao, inicio: int) -> int | None:
    """O bin de maior energia numa varredura de 10 em 10 Hz (Goertzel de uma frequência só) nos primeiros 100 ms."""
    fim = min(len(g.x), inicio + js_round(g.taxa * 0.1))
    if fim <= inicio:
        return None
    janela = g.janela(inicio, fim)
    a, b, p = VARREDURA_HZ
    return max(range(a, min(b, g.taxa // 2) + 1, p), key=lambda f: goertzel(janela, f))


def medir_apito(g: Gravacao, inicio: int) -> dict:
    fracoes = _fracoes_do_tom(g, inicio)
    fim = min(len(g.x), inicio + js_round(g.taxa * DURACAO_APITO_S))
    pico = max(g.env[inicio:fim], default=0.0)
    return {
        "inicio_s": round(inicio / g.taxa, 4),
        "fracao_tom": round(statistics.median(fracoes), 3) if fracoes else 0.0,
        "frequencia_medida_hz": _frequencia_medida(g, inicio),
        "duracao_tom_s": round(_duracao_do_tom(g, inicio), 3),
        "pico_envelope": round(pico, 4),
        "pico_dbfs": db(pico),
    }
