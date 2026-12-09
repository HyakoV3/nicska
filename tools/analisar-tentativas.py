#!/usr/bin/env python3
"""Analisa o áudio de tentativas do Nicska, uma a uma (Etapa 1 do roadmap, docs/calibracao.md). Só a biblioteca padrão.

Uso:  python3 tools/analisar-tentativas.py ARQUIVO... [--json backup.json] [--gabarito gabarito.csv] [--saida-json relatorio.json]
                                          [--sensibilidade 0.6] [--tempo-morto-ms 60] [--frequencia-apito 2700] [--tolerancia-ms 20]

ARQUIVO é um áudio de tentativa: WAV (PCM 8/16/24/32 bits ou float de 32 bits; estéreo vira mono pela média) ou o áudio que o app envia
("Enviar áudio": .ogg/.webm/.m4a/.mp4), que é convertido com o ffmpeg (precisa estar no PATH). Um arquivo .json no lugar do áudio é o documento
exportado pelo app (`nicska/1` ou `nicska-backup/1`, docs/FORMATO.md), que não leva áudio: serve para casar cada áudio com a sua tentativa pelo
`audio_sha256` (o SHA-256 dos bytes do arquivo enviado pelo app) e, casando, comparar os disparos e usar a sensibilidade e o tempo morto
gravados nela. Só com JSON, sem áudio, sai o resumo dos disparos guardados (contagem, splits, menor split).

`gabarito.csv` (opcional) tem o tempo de referência de cada áudio (timer comercial ou vídeo a 60 fps ou mais), separado por ponto e vírgula:

    arquivo;disparos_s
    tentativa-01.wav;1,48 1,73 1,98 2,21

`disparos_s` são segundos desde o apito (vírgula ou ponto). Sem gabarito, a referência é a tentativa do JSON casada pelo SHA-256, se houver.

O detector aqui é uma CÓPIA, em Python, de `src/lib/detector.ts` (mesmo algoritmo, mesmas constantes e mesmos padrões; o apito padrão vem de
`src/lib/apito.ts`). `tools/test_analisar_tentativas.py` confere que as constantes continuam iguais às do TypeScript: mudou lá, muda aqui.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import sys
from dataclasses import dataclass
from pathlib import Path

from tentativas_analise import Audio, Pedido, analisar_audio, particionar
from tentativas_detector import OpcoesDetector
from tentativas_referencia import Referencia, ler_gabarito, resumo_do_documento, tentativas_do_documento
from tentativas_sinal import FREQUENCIA_APITO_PADRAO, SENSIBILIDADE_PADRAO, TEMPO_MORTO_MS_PADRAO
from tentativas_texto import texto
from tentativas_wav import ler_audio

# Este arquivo é só a linha de comando; o resto mora ao lado, em tools/tentativas_*.py: sinal (constantes e Goertzel), detector, envelope e tom
# (a cópia do detector), wav (leitura do áudio), medidas e disparos (o apito e cada tiro), referencia (gabarito, documento do app e casamento),
# analise (o relatório de uma tentativa) e texto.


def _argumentos(argv: list[str] | None) -> argparse.Namespace:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("arquivos", nargs="+", type=Path, help="áudios de tentativa (WAV, ou .ogg/.webm com ffmpeg) e documentos .json do app")
    ap.add_argument("--json", dest="documentos", action="append", type=Path, default=[], help="documento do app (nicska/1 ou backup), para casar pelo audio_sha256")
    ap.add_argument("--gabarito", type=Path, help="CSV arquivo;disparos_s com a referência de cada áudio")
    ap.add_argument("--saida-json", type=Path, help="grava o relatório completo em JSON")
    ap.add_argument("--sensibilidade", type=float, help=f"padrão: o da tentativa casada, senão {SENSIBILIDADE_PADRAO}")
    ap.add_argument("--tempo-morto-ms", type=int, help=f"padrão: o da tentativa casada, senão {TEMPO_MORTO_MS_PADRAO}")
    ap.add_argument("--frequencia-apito", type=float, default=FREQUENCIA_APITO_PADRAO)
    ap.add_argument("--tolerancia-ms", type=int, default=20, help="distância máxima para casar um disparo com a referência (padrão 20)")
    return ap.parse_args(argv)


def _ler_tentativas(documentos: list[Path]) -> list[dict]:
    try:
        return [t for d in documentos for t in tentativas_do_documento(d)]
    except (ValueError, json.JSONDecodeError) as e:
        raise SystemExit(str(e))


@dataclass(frozen=True)
class _Contexto:
    """A linha de comando, as tentativas dos documentos (e por audio_sha256) e o gabarito (por nome de arquivo)."""

    args: argparse.Namespace
    tentativas: list[dict]
    gabarito: dict[str, list[int]]

    def tentativa(self, sha256: str) -> dict | None:
        """A tentativa casada pelo SHA-256 do áudio (a última, se houver mais de uma)."""
        por_sha = {t["audio_sha256"]: t for t in self.tentativas if t.get("audio_sha256")}
        return por_sha.get(sha256)

    def opcoes(self, t: dict | None) -> OpcoesDetector:
        """A sensibilidade e o tempo morto da linha de comando; senão, os da tentativa casada; senão, os padrões."""
        det = (t or {}).get("detector") or {}
        a = self.args
        sens = a.sensibilidade if a.sensibilidade is not None else det.get("sensibilidade", SENSIBILIDADE_PADRAO)
        morto = a.tempo_morto_ms if a.tempo_morto_ms is not None else det.get("tempo_morto_ms", TEMPO_MORTO_MS_PADRAO)
        return OpcoesDetector(sens, morto, a.frequencia_apito)

    def referencia(self, caminho: Path, t: dict | None) -> Referencia | None:
        """O gabarito vence a tentativa casada pelo SHA-256; sem nenhum dos dois, não há referência."""
        if caminho.name in self.gabarito:
            return Referencia(self.gabarito[caminho.name], "gabarito", self.args.tolerancia_ms)
        if t is not None:
            return Referencia(list(t.get("disparos_ms") or []), "app", self.args.tolerancia_ms)
        return None


def _contexto(a: argparse.Namespace, documentos: list[Path]) -> _Contexto:
    tentativas = _ler_tentativas(documentos)
    return _Contexto(a, tentativas, ler_gabarito(a.gabarito) if a.gabarito else {})


def _relatorio_do_audio(caminho: Path, ctx: _Contexto) -> dict:
    rel = {"arquivo": str(caminho)}
    try:
        rel["sha256"] = hashlib.sha256(caminho.read_bytes()).hexdigest()
        x, taxa, canais = ler_audio(caminho)
    except (OSError, ValueError) as e:
        rel["erro"] = str(e)
        return rel
    t = ctx.tentativa(rel["sha256"])
    rel.update(analisar_audio(Audio(x, taxa), Pedido(ctx.opcoes(t), ctx.referencia(caminho, t))))
    rel["canais_originais"] = canais
    if t is not None:
        rel["tentativa"] = {"id": t.get("id"), "data": t.get("data"), "inicio": t.get("inicio"), "editada": t.get("editada")}
    return rel


def _relatorios(ctx: _Contexto, audios: list[Path]) -> list[dict]:
    """Um relatório por áudio; sem áudio, o resumo de cada tentativa dos documentos."""
    if audios:
        return [_relatorio_do_audio(caminho, ctx) for caminho in audios]
    return [resumo_do_documento(t) for t in ctx.tentativas]


def principal(argv: list[str] | None = None) -> int:
    a = _argumentos(argv)
    documentos, audios = particionar(a.arquivos, lambda p: p.suffix.lower() == ".json")
    relatorios = _relatorios(_contexto(a, list(a.documentos) + documentos), audios)
    print("\n\n".join(map(texto, relatorios)))
    if a.saida_json:
        a.saida_json.write_text(json.dumps({"ferramenta": "analisar-tentativas", "tentativas": relatorios}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 1 if any("erro" in r for r in relatorios) else 0


if __name__ == "__main__":
    sys.exit(principal())
