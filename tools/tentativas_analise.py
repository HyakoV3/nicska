"""O relatório de UMA tentativa de tools/analisar-tentativas.py (sem os campos de arquivo): detector, medidas, tempos e referência."""
from __future__ import annotations

import statistics
from dataclasses import dataclass, field
from typing import Callable, Iterable, Sequence, TypeVar

from tentativas_detector import Detector, OpcoesDetector
from tentativas_disparos import medir_disparos
from tentativas_medidas import SUSPEITO_VIZINHO_DB, Gravacao, db, medir_apito, ms_do_disparo
from tentativas_referencia import Referencia, comparar, splits, vizinho
from tentativas_sinal import JANELA_ENVELOPE_S, SUBIDA, TAU_CAUDA_S, js_round

T = TypeVar("T")


def particionar(itens: Iterable[T], criterio: Callable) -> tuple[list[T], list[T]]:
    """(os que passam no critério, os que não passam), na ordem original."""
    grupos: dict[bool, list[T]] = {True: [], False: []}
    for item in itens:
        grupos[bool(criterio(item))].append(item)
    return grupos[True], grupos[False]


@dataclass(frozen=True)
class Audio:
    """Amostras mono de −1 a 1 e a taxa."""

    x: Sequence[float]
    taxa: int


@dataclass(frozen=True)
class Pedido:
    """O que analisar: as opções do detector e, se houver, a referência para comparar."""

    opcoes: OpcoesDetector = field(default_factory=OpcoesDetector)
    referencia: Referencia | None = None


@dataclass(frozen=True)
class _Zero:
    """A amostra do apito (None sem apito), de onde os tempos são contados."""

    amostra: int | None
    taxa: int

    def ms(self, amostra: int) -> int | None:
        return js_round((amostra - self.amostra) / self.taxa * 1000) if self.amostra is not None else None

    def valido(self, m: dict) -> bool:
        """Sem apito vale tudo; com apito, só o que veio depois dele."""
        return self.amostra is None or m["ms"] >= 0


def _parametros(det: Detector) -> dict:
    o = det.opcoes
    return {
        "sensibilidade": o.sensibilidade, "tempo_morto_ms": o.tempo_morto_ms, "frequencia_apito": o.frequencia_apito,
        "piso": round(det.piso, 4), "subida": SUBIDA, "tau_cauda_s": TAU_CAUDA_S, "janela_envelope_ms": JANELA_ENVELOPE_S * 1000,
    }


def _resumo_do_envelope(env: list[float], zero: int | None) -> dict:
    antes = env[:zero] if zero else env  # sem apito (ou apito na amostra 0), o fundo é medido no arquivo todo
    fundo = statistics.median(antes) if antes else None
    pico = max(env, default=0.0)
    return {"ruido_fundo": None if fundo is None else round(fundo, 5), "ruido_fundo_dbfs": db(fundo), "pico": round(pico, 4), "pico_dbfs": db(pico)}


def _tempos(ms: list[int], tempo_morto_ms: float) -> dict:
    sp = splits(ms)
    menor = min(sp) if sp else None
    return {"disparos_ms": ms, "splits_ms": sp, "menor_split_ms": menor, "folga_tempo_morto_ms": (menor - tempo_morto_ms) if sp else None}


def _suspeitos(disparos: list[dict]) -> dict:
    """Sem referência, os vizinhos são os disparos 10 dB ou mais abaixo da mediana dos picos."""
    abaixo = [m for m in disparos if m["nivel_rel_db"] is not None and m["nivel_rel_db"] <= SUSPEITO_VIZINHO_DB]
    return {"vizinhos": [vizinho(m) for m in abaixo], "vizinhos_por": "suspeita_por_nivel"}


def _disparos(g: Gravacao, r: dict) -> tuple[list[dict], list[dict]]:
    """Mede os disparos, marca em cada um o tempo desde o apito e separa os (válidos, antes do apito)."""
    zero = _Zero(r["apito"]["amostra"] if r["apito"] else None, g.taxa)
    medidas = medir_disparos(g, r["disparos"])
    for m, d in zip(medidas, r["disparos"]):
        m["ms"] = zero.ms(d["amostra"])
    return particionar(medidas, zero.valido)


def analisar_audio(audio: Audio, pedido: Pedido = Pedido()) -> dict:
    """O relatório de UMA tentativa (sem os campos de arquivo)."""
    det = Detector(audio.taxa, pedido.opcoes)
    r = det.analisar(audio.x)
    g = Gravacao(audio.x, r["envelope"], audio.taxa, pedido.opcoes.frequencia_apito)
    apito = r["apito"]
    zero = apito["amostra"] if apito else None
    validos, antes = _disparos(g, r)
    rel = {
        "taxa": audio.taxa,
        "duracao_s": round(len(audio.x) / audio.taxa, 3),
        "parametros": _parametros(det),
        "envelope": _resumo_do_envelope(r["envelope"], zero),
        "apito": ({**medir_apito(g, zero), "por": apito["por"]} if apito else None),
        "zero": "apito" if zero is not None else "inicio_do_arquivo",
        "disparos": validos,
        "antes_do_apito": antes,
        "tons_ignorados": len(r["descartados_tom"]),
        **_tempos([ms_do_disparo(m) for m in validos], pedido.opcoes.tempo_morto_ms),
    }
    rel.update(comparar(validos, pedido.referencia) if pedido.referencia is not None else _suspeitos(validos))
    return rel
