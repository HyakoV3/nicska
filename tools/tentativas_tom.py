"""A procura do apito pelo tom no detector de tools/analisar-tentativas.py (cópia de src/lib/detector*.ts; nenhum número pode mudar)."""
from __future__ import annotations

import math
from typing import TYPE_CHECKING, Sequence

from tentativas_envelope import Historico
from tentativas_sinal import FRACAO_INICIO, FRACAO_TOM, HITS_PARA_APITO, NIVEL_MINIMO_TOM, Janela, fracao_de_tom

if TYPE_CHECKING:
    from tentativas_detector import Detector


def _tem_tom(janela: Janela, frequencia: float) -> bool:
    """A janela de procura do apito: nível mínimo e fração do tom acima do limiar."""
    x = janela.x
    energia = 0.0
    for i in range(janela.ini, janela.fim):
        energia += x[i] * x[i]
    nivel = math.sqrt(energia / (janela.fim - janela.ini))
    tom = fracao_de_tom(janela, frequencia) if nivel >= NIVEL_MINIMO_TOM else 0.0
    return tom >= FRACAO_TOM


class ProcuraDoTom:
    """A procura do apito pelo tom: janelas de 20 ms a cada 2,5 ms; HITS_PARA_APITO seguidas com tom marcam o apito."""

    def __init__(self, det: Detector, x: Sequence[float]):
        self.det = det
        self.x = x
        self.proximo = det.tam_tom
        self.hits = 0

    def passo(self, hist: Historico) -> int | None:
        """A amostra de início do apito, quando ele acaba de ser achado; senão None."""
        det = self.det
        agora = len(hist.env)
        if agora < self.proximo:
            return None
        self.proximo += det.passo_tom
        achou = _tem_tom(Janela(self.x, agora - det.tam_tom, agora, det.taxa), det.opcoes.frequencia_apito)
        self.hits = self.hits + 1 if achou else 0
        return self._inicio(hist) if self.hits >= HITS_PARA_APITO else None

    def _inicio(self, hist: Historico) -> int:
        """Recua do fim da janela até o envelope cair abaixo de FRACAO_INICIO do pico do tom."""
        det = self.det
        fim = len(hist.env)
        primeiro = fim - (self.hits - 1) * det.passo_tom
        pico = hist.pico(range(max(0, primeiro - det.tam_tom), fim + 1))
        return hist.recuar(range(fim - 1, hist.minimo(), -1), FRACAO_INICIO * pico)
