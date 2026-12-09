"""Cópia, em Python, de `Detector` + `analisar` de src/lib/detector*.ts, rodando sobre o áudio inteiro (tools/analisar-tentativas.py).

Guarda o envelope e a cauda de todas as amostras e, para cada disparo, o limiar que ele venceu (o relatório precisa disso; o detector do app
não guarda). A ordem das contas é a do TypeScript: nenhum número pode mudar.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Sequence

from tentativas_envelope import Historico
from tentativas_tom import ProcuraDoTom
from tentativas_sinal import (ATRASO_CAUDA_S, CONFIRMACAO_S, FRACAO_TOM, FREQUENCIA_APITO_PADRAO, HISTORICO_S, JANELA_ENVELOPE_S, JANELA_TOM_S,
                              PASSO_TOM_S, SENSIBILIDADE_PADRAO, SUBIDA, TAU_CAUDA_S, TEMPO_MORTO_MS_PADRAO, Janela, fracao_de_tom, js_round,
                              piso_de_nivel)


@dataclass(frozen=True)
class OpcoesDetector:
    """As opções do detector (OpcoesDetector de detector.ts)."""

    sensibilidade: float = SENSIBILIDADE_PADRAO
    tempo_morto_ms: float = TEMPO_MORTO_MS_PADRAO
    frequencia_apito: float = FREQUENCIA_APITO_PADRAO
    esperar_apito: bool = True


@dataclass(frozen=True)
class _Candidato:
    n: int
    resolver_em: int
    limiar: float
    env: float


class Detector:
    """As opções convertidas em amostras para uma taxa; `analisar` varre o áudio inteiro."""

    def __init__(self, taxa: int, opcoes: OpcoesDetector = OpcoesDetector()):
        self.taxa = taxa
        self.opcoes = opcoes
        self.piso = piso_de_nivel(opcoes.sensibilidade)
        self.janela_env = max(1, js_round(taxa * JANELA_ENVELOPE_S))
        self.tam_hist = math.ceil(taxa * HISTORICO_S)
        self.tam_conf = js_round(taxa * CONFIRMACAO_S)
        self.tam_tom = js_round(taxa * JANELA_TOM_S)
        self.passo_tom = max(1, js_round(taxa * PASSO_TOM_S))
        self.morto = js_round(taxa * opcoes.tempo_morto_ms / 1000)
        self.decaimento = math.exp(-1 / (TAU_CAUDA_S * taxa))
        self.atraso_cauda = max(1, js_round(taxa * ATRASO_CAUDA_S))

    def analisar(self, x: Sequence[float]) -> dict:
        v = _Varredura(self, x)
        for amostra in x:
            v.passo(amostra)
        return {"apito": v.apito, "disparos": v.disparos, "descartados_tom": v.descartados_tom, "envelope": v.hist.env, "cauda": v.hist.caudas}


class _Varredura:
    """O estado de uma passada do detector: candidato aberto, procura do apito e o que foi achado."""

    def __init__(self, det: Detector, x: Sequence[float]):
        self.det = det
        self.x = x
        self.hist = Historico(det)
        self.tom = ProcuraDoTom(det, x)
        self.ultimo = -math.inf
        self.candidato: _Candidato | None = None
        self.apito: dict | None = None
        self.disparos: list[dict] = []
        self.descartados_tom: list[dict] = []

    def esperando_apito(self) -> bool:
        return self.det.opcoes.esperar_apito and self.apito is None

    def passo(self, v: float) -> None:
        """Uma amostra: envelope e cauda, candidato a disparo e procura do apito, na ordem do TypeScript."""
        e, cauda_antes = self.hist.empurrar(v)
        self._abrir_candidato(e, cauda_antes)
        self._resolver_candidato()
        if self.esperando_apito():
            self._procurar_tom()

    def _abrir_candidato(self, e: float, cauda_antes: float) -> None:
        """Abre um candidato quando o envelope passa do piso e de SUBIDA vezes a cauda, fora do tempo morto do anterior."""
        det = self.det
        n = len(self.hist.env) - 1
        if self.candidato is None and e > det.piso and e > SUBIDA * cauda_antes and n - self.ultimo > det.morto:
            self.candidato = _Candidato(n, n + det.tam_conf, max(det.piso, SUBIDA * cauda_antes), e)
            self.ultimo = n

    def _resolver_candidato(self) -> None:
        c = self.candidato
        agora = len(self.hist.env)
        if c is None or agora <= c.resolver_em:
            return
        self.candidato = None
        inicio = self.hist.inicio_do_som(c.n)
        janela = Janela(self.x, max(inicio, agora - self.det.tam_hist), agora, self.det.taxa)
        tom = fracao_de_tom(janela, self.det.opcoes.frequencia_apito)
        self._classificar({"amostra": inicio, "detectado_em": c.n, "limiar": c.limiar, "env_no_disparo": c.env, "tom": tom})

    def _classificar(self, info: dict) -> None:
        """Sem tom é disparo; com tom é o apito (por subida), se ainda não houver um, ou um tom descartado."""
        if info["tom"] < FRACAO_TOM:
            self.disparos.append(info)
        elif self.esperando_apito():
            self.apito = {"amostra": info["amostra"], "por": "subida"}
        else:
            self.descartados_tom.append(info)

    def _procurar_tom(self) -> None:
        inicio = self.tom.passo(self.hist)
        if inicio is not None:
            self.apito = {"amostra": inicio, "por": "tom"}
            self.candidato = None  # um candidato aberto sobre este mesmo tom não é tiro
