"""O histórico do envelope e da cauda do detector de tools/analisar-tentativas.py (cópia de src/lib/detector*.ts; nenhum número pode mudar)."""
from __future__ import annotations

import math
from typing import TYPE_CHECKING

from tentativas_sinal import FRACAO_INICIO, js_round

if TYPE_CHECKING:
    from tentativas_detector import Detector


class Historico:
    """O envelope (RMS de `janela_env` amostras) e a cauda de cada amostra, lidos como o buffer circular do TypeScript."""

    def __init__(self, det: Detector):
        self.det = det
        self.quadrados = [0.0] * det.janela_env
        self.soma = 0.0
        self.cauda = 0.0
        self.env: list[float] = []
        self.caudas: list[float] = []

    def empurrar(self, v: float) -> tuple[float, float]:
        """Acrescenta uma amostra; devolve o envelope dela e a cauda de `atraso_cauda` amostras antes (a atual, no começo)."""
        det = self.det
        q = v * v
        pos = len(self.env) % det.janela_env
        self.soma += q - self.quadrados[pos]
        self.quadrados[pos] = q
        e = math.sqrt(max(0.0, self.soma) / det.janela_env)
        self.env.append(e)
        n = len(self.env) - 1
        cauda_antes = self.caudas[n - det.atraso_cauda] if n >= det.atraso_cauda else self.cauda
        self.cauda = max(e, self.cauda * det.decaimento)
        self.caudas.append(self.cauda)
        return e, cauda_antes

    def ler(self, i: int) -> float:
        """Um índice ainda não escrito devolve o de `tam_hist` amostras atrás (ou 0), como o buffer circular."""
        if i < len(self.env):
            return self.env[i]
        j = i - self.det.tam_hist
        return self.env[j] if j >= 0 else 0.0

    def pico(self, indices: range) -> float:
        pico = 0.0
        for i in indices:
            pico = max(pico, self.ler(i))
        return pico

    def recuar(self, passos: range, limiar: float) -> int:
        """Anda para trás (`passos` decrescente) enquanto a amostra anterior passa do limiar; devolve onde parou."""
        return next((j for j in passos if self.ler(j - 1) <= limiar), min(passos.start, passos.stop))

    def minimo(self) -> int:
        """O índice mais antigo que o histórico ainda guarda."""
        return max(0, len(self.env) - self.det.tam_hist)

    def inicio_do_som(self, c: int) -> int:
        """inicioDoSom de detector.ts: recua do disparo até o envelope cair abaixo de FRACAO_INICIO do pico (no máximo 6 ms)."""
        taxa = self.det.taxa
        fim_pico = min(len(self.env) - 1, c + js_round(taxa * 0.005))
        pico = self.pico(range(max(0, c - 1), fim_pico + 1))
        piso = max(self.minimo(), c - js_round(taxa * 0.006))
        return self.recuar(range(c, piso, -1), FRACAO_INICIO * pico)
