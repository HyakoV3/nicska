"""As constantes e as peças puras do detector de tools/analisar-tentativas.py: arredondamento do JavaScript, piso de nível e Goertzel.

CÓPIA de `src/lib/detector*.ts` (mesmo algoritmo, mesmas constantes e mesmos padrões; o apito padrão vem de `src/lib/apitoSom.ts`).
`tools/test_analisar_tentativas.py` confere que as constantes continuam iguais às do TypeScript: mudou lá, muda aqui.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Sequence

# --- Em sincronia com src/lib/detector.ts (conferido por tools/test_analisar_tentativas.py) ---------------------------------------------------
SENSIBILIDADE_PADRAO = 0.6  # OPCOES_PADRAO.sensibilidade
TEMPO_MORTO_MS_PADRAO = 60  # OPCOES_PADRAO.tempoMortoMs
FREQUENCIA_APITO_PADRAO = 2700  # OPCOES_PADRAO.frequenciaApito (= FREQUENCIA_PADRAO de src/lib/apito.ts)
SUBIDA = 2.2
TAU_CAUDA_S = 0.06
JANELA_ENVELOPE_S = 0.002
ATRASO_CAUDA_S = 0.004
CONFIRMACAO_S = 0.03
HISTORICO_S = 0.15
FRACAO_INICIO = 0.35
FRACAO_TOM = 0.3
NIVEL_MINIMO_TOM = 0.01
JANELA_TOM_S = 0.02
PASSO_TOM_S = 0.0025
HITS_PARA_APITO = 8
DESVIOS_TOM_HZ = (-50, 0, 50)
# --- Em sincronia com src/lib/apito.ts ---------------------------------------------------------------------------------------------------------
DURACAO_APITO_S = 0.5  # DURACAO_PADRAO


def js_round(x: float) -> int:
    """Math.round do JavaScript (meio para cima), não o arredondamento bancário do Python."""
    return math.floor(x + 0.5)


def piso_de_nivel(sensibilidade: float) -> float:
    """pisoDeNivel de detector.ts: 0,6 vale 0,05; 1 vale o mínimo de 0,01."""
    s = sensibilidade if isinstance(sensibilidade, (int, float)) and math.isfinite(sensibilidade) else SENSIBILIDADE_PADRAO
    s = min(1.0, max(0.0, s))
    return max(0.01, 0.125 * (1 - s))


@dataclass(frozen=True)
class Janela:
    """O trecho x[ini, fim) de um áudio de `taxa` amostras por segundo."""

    x: Sequence[float]
    ini: int
    fim: int
    taxa: float


def goertzel(janela: Janela, frequencia: float) -> float:
    """|X|² de Goertzel do trecho numa frequência."""
    x = janela.x
    w = 2 * math.pi * frequencia / janela.taxa
    c = 2 * math.cos(w)
    s1 = s2 = 0.0
    for i in range(janela.ini, janela.fim):
        s0 = x[i] + c * s1 - s2
        s2 = s1
        s1 = s0
    return s1 * s1 + s2 * s2 - c * s1 * s2


def _energia(janela: Janela) -> float:
    x = janela.x
    return sum(x[i] * x[i] for i in range(janela.ini, janela.fim))


def fracao_de_tom(janela: Janela, frequencia: float) -> float:
    """fracaoDeTom de detector.ts: fração da energia do trecho perto de `frequencia` (soma ±50 Hz)."""
    n = janela.fim - janela.ini
    if n <= 0:
        return 0.0
    energia = _energia(janela)
    if energia <= 1e-12:
        return 0.0
    tom = sum(goertzel(janela, frequencia + d) for d in DESVIOS_TOM_HZ)
    return min(1.0, 2 * tom / (n * energia))
