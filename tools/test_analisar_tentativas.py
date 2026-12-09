#!/usr/bin/env python3
"""Testes de tools/analisar-tentativas.py, com WAVs sintéticos (nenhum áudio de pessoa).  Uso:  python3 tools/test_analisar_tentativas.py"""
import contextlib
import hashlib
import importlib.util
import io
import json
import math
import random
import re
import struct
import sys
import tempfile
import unittest
from dataclasses import dataclass
from pathlib import Path

import tentativas_sinal as py
import tentativas_wav
from tentativas_analise import Audio, Pedido, analisar_audio
from tentativas_referencia import Referencia, casar

RAIZ = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("analisar", RAIZ / "tools" / "analisar-tentativas.py")
a = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = a  # as dataclasses do módulo procuram o módulo pelo nome
spec.loader.exec_module(a)

SR = 48000
FUNDO = 0.002  # ruído de fundo
HZ = 2700  # o apito
SEMENTE = 7


def _somar_tiro(x, som):
    """Estouro que decai em ~15 ms mais cauda de eco de ~250 ms."""
    ini = round(som["t"] * SR)
    nivel = som.get("nivel", 0.7)
    rr = random.Random(round(som["t"] * 1000) + 3)
    for i in range(min(SR, len(x) - ini)):
        t = i / SR
        env = nivel * math.exp(-t / 0.015) + 0.12 * nivel * math.exp(-t / 0.25)
        x[ini + i] += env * (2 * rr.random() - 1)


def _somar_apito(x, som):
    """Tom de 0,5 s com rampa de 2 ms."""
    ini = round(som["t"] * SR)
    nivel = som.get("nivel", 0.7)
    for i in range(min(round(0.5 * SR), len(x) - ini)):
        x[ini + i] += nivel * min(1, i / round(0.002 * SR)) * math.sin(2 * math.pi * HZ * i / SR)


def sinal(duracao, sons):
    """O mesmo molde de tests/detector.test.ts: ruído de fundo, tiros e apito."""
    r = random.Random(SEMENTE)
    x = [FUNDO * (2 * r.random() - 1) for _ in range(round(duracao * SR))]
    for s in sons:
        (_somar_tiro if s["tipo"] == "tiro" else _somar_apito)(x, s)
    return [max(-1.0, min(1.0, v)) for v in x]


@dataclass(frozen=True)
class Wav:
    """Amostras de −1 a 1 e como gravá-las: PCM de 16 bits ou float de 32, repetidas em `canais`."""

    x: list
    canais: int = 1
    flutuante: bool = False


def gravar_wav(caminho, wav):
    canais = wav.canais
    x = [v for v in wav.x for _ in range(canais)]
    if wav.flutuante:
        dados, formato, bits = struct.pack(f"<{len(x)}f", *x), 3, 32
    else:
        dados, formato, bits = struct.pack(f"<{len(x)}h", *(max(-32768, min(32767, round(v * 32767))) for v in x)), 1, 16
    quadro = canais * bits // 8
    fmt = struct.pack("<HHIIHH", formato, canais, SR, SR * quadro, quadro, bits)
    corpo = b"WAVE" + b"fmt " + struct.pack("<I", len(fmt)) + fmt + b"LIST" + struct.pack("<I", 4) + b"INFO" + b"data" + struct.pack("<I", len(dados)) + dados
    Path(caminho).write_bytes(b"RIFF" + struct.pack("<I", len(corpo)) + corpo)


TIROS = [1.5, 1.75, 2.0]
SONS = [{"t": 0.5, "tipo": "apito"}] + [{"t": t, "tipo": "tiro"} for t in TIROS]


def rodar(argv):
    with contextlib.redirect_stdout(io.StringIO()) as s:
        codigo = a.principal(argv)
    return codigo, s.getvalue()


class Sincronia(unittest.TestCase):
    """As constantes da cópia em Python têm de ser as de src/lib/detector.ts e src/lib/apitoSom.ts (as do apito)."""

    def test_constantes_iguais_as_do_typescript(self):
        # o detector mora em src/lib/detector.ts e nos irmãos detector*.ts (opções, sinal, histórico, tom, a classe incremental)
        ts = "\n".join(p.read_text(encoding="utf-8") for p in sorted((RAIZ / "src/lib").glob("detector*.ts")))
        consts = dict(re.findall(r"^(?:export )?const ([A-Z_]+) = ([-\d.]+);", ts, re.M))
        for nome in ["SUBIDA", "TAU_CAUDA_S", "JANELA_ENVELOPE_S", "ATRASO_CAUDA_S", "CONFIRMACAO_S", "HISTORICO_S", "FRACAO_INICIO", "FRACAO_TOM",
                     "NIVEL_MINIMO_TOM", "JANELA_TOM_S", "PASSO_TOM_S", "HITS_PARA_APITO"]:
            self.assertIn(nome, consts, f"{nome} sumiu de src/lib/detector*.ts")
            self.assertEqual(float(consts[nome]), getattr(py, nome), nome)
        desvios = re.search(r"DESVIOS_TOM_HZ = \[([^\]]+)\]", ts).group(1)
        self.assertEqual(tuple(int(v) for v in desvios.split(",")), py.DESVIOS_TOM_HZ)
        padrao = re.search(r"OPCOES_PADRAO: OpcoesDetector = \{([^}]+)\}", ts).group(1)
        self.assertIn(f"sensibilidade: {py.SENSIBILIDADE_PADRAO}", padrao)
        self.assertIn(f"tempoMortoMs: {py.TEMPO_MORTO_MS_PADRAO}", padrao)
        self.assertIn(f"frequenciaApito: {py.FREQUENCIA_APITO_PADRAO}", padrao)
        self.assertIn("Math.max(0.01, 0.125 * (1 - s))", ts)  # pisoDeNivel
        apito = (RAIZ / "src/lib/apitoSom.ts").read_text(encoding="utf-8")
        self.assertIn(f"FREQUENCIA_PADRAO = {py.FREQUENCIA_APITO_PADRAO};", apito)
        self.assertIn(f"DURACAO_PADRAO = {py.DURACAO_APITO_S};", apito)

    def test_piso_e_arredondamento_do_javascript(self):
        self.assertAlmostEqual(py.piso_de_nivel(0.6), 0.05)
        self.assertEqual(py.piso_de_nivel(1), 0.01)
        self.assertAlmostEqual(py.piso_de_nivel(float("nan")), 0.05)
        self.assertEqual((py.js_round(2.5), py.js_round(0.5), py.js_round(-0.5)), (3, 1, 0))


class Detector(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rel = analisar_audio(Audio(sinal(2.6, SONS), SR))

    def test_apito_e_goertzel(self):
        ap = self.rel["apito"]
        self.assertAlmostEqual(ap["inicio_s"], 0.5, delta=0.003)
        self.assertGreater(ap["fracao_tom"], 0.8)
        self.assertEqual(ap["frequencia_medida_hz"], 2700)
        self.assertAlmostEqual(ap["duracao_tom_s"], 0.5, delta=0.03)

    def test_disparos_desde_o_apito_e_menor_split(self):
        self.assertEqual(len(self.rel["disparos_ms"]), 3)
        for ms, t in zip(self.rel["disparos_ms"], TIROS):
            self.assertAlmostEqual(ms, (t - 0.5) * 1000, delta=3)
        self.assertAlmostEqual(self.rel["menor_split_ms"], 250, delta=3)
        self.assertEqual(self.rel["folga_tempo_morto_ms"], self.rel["menor_split_ms"] - 60)

    def test_limiar_subida_pico_e_cauda(self):
        for m in self.rel["disparos"]:
            self.assertGreaterEqual(m["limiar"], py.piso_de_nivel(0.6))
            self.assertGreater(m["margem"], 1)  # o envelope passou do limiar
            self.assertLess(m["subida_ms"], 3)  # sobe de uma vez
            self.assertGreater(m["pico_envelope"], 0.2)
            self.assertLess(m["pico_dbfs"], 0)
            self.assertIsNotNone(m["cauda_ms"])
            self.assertLess(m["cauda_ms"], 250)  # o estouro cai a 10% antes do tiro seguinte
            self.assertLess(m["tom"], py.FRACAO_TOM)
            self.assertAlmostEqual(m["nivel_rel_db"], 0, delta=2)
        self.assertLess(self.rel["envelope"]["ruido_fundo"], 0.005)

    def test_sem_apito_conta_do_inicio_do_arquivo(self):
        rel = analisar_audio(Audio(sinal(1.6, [{"t": 0.5, "tipo": "tiro"}, {"t": 1.0, "tipo": "tiro"}]), SR))
        self.assertIsNone(rel["apito"])
        self.assertEqual(rel["zero"], "inicio_do_arquivo")
        self.assertEqual(len(rel["disparos_ms"]), 2)
        self.assertAlmostEqual(rel["disparos_ms"][0], 500, delta=3)

    def test_vizinho_mais_baixo_pela_referencia_e_pela_suspeita(self):
        sons = SONS + [{"t": 2.4, "tipo": "tiro", "nivel": 0.15}]
        x = sinal(3.0, sons)
        ref = [round((t - 0.5) * 1000) for t in TIROS]
        com = analisar_audio(Audio(x, SR), Pedido(referencia=Referencia(ref, "gabarito")))
        self.assertEqual(com["referencia"]["casados"], 3)
        self.assertEqual(com["referencia"]["perdidos_ms"], [])
        self.assertEqual(len(com["vizinhos"]), 1)
        self.assertAlmostEqual(com["vizinhos"][0]["ms"], 1900, delta=3)
        self.assertAlmostEqual(com["vizinhos"][0]["nivel_rel_db"], 20 * math.log10(0.15 / 0.7), delta=3)
        sem = analisar_audio(Audio(x, SR))
        self.assertEqual(sem["vizinhos_por"], "suspeita_por_nivel")
        self.assertEqual([round(v["ms"], -2) for v in sem["vizinhos"]], [1900])

    def test_casar_com_tolerancia(self):
        pares, perdidos, extras = casar([1000, 1250, 1600], Referencia([1005, 1240, 1500], tolerancia_ms=20))
        self.assertEqual(pares, [(0, 0), (1, 1)])
        self.assertEqual((perdidos, extras), ([2], [2]))


class Arquivos(unittest.TestCase):
    def test_wav_float_e_estereo(self):
        x = sinal(0.3, [])
        with tempfile.TemporaryDirectory() as d:
            gravar_wav(Path(d) / "f.wav", Wav(x, canais=2, flutuante=True))
            y, taxa, canais = tentativas_wav.ler_wav(Path(d) / "f.wav")
        self.assertEqual((taxa, canais, len(y)), (SR, 2, len(x)))
        self.assertAlmostEqual(y[100], x[100], places=6)

    def test_casa_pelo_sha256_e_usa_os_parametros_da_tentativa(self):
        with tempfile.TemporaryDirectory() as d:
            wav = Path(d) / "t1.wav"
            gravar_wav(wav, Wav(sinal(2.6, SONS)))
            sha = hashlib.sha256(wav.read_bytes()).hexdigest()
            doc = {"formato": "nicska/1", "tentativas": [{"id": "abc", "disparos_ms": [1000, 1250, 1500], "audio_sha256": sha,
                                                         "detector": {"versao": 1, "sensibilidade": 0.7, "tempo_morto_ms": 80}}]}
            (Path(d) / "doc.json").write_text(json.dumps(doc), encoding="utf-8")
            codigo, saida = rodar([str(wav), "--json", str(Path(d) / "doc.json"), "--saida-json", str(Path(d) / "r.json")])
            r = json.loads((Path(d) / "r.json").read_text(encoding="utf-8"))["tentativas"][0]
        self.assertEqual(codigo, 0)
        self.assertEqual(r["tentativa"]["id"], "abc")
        self.assertEqual((r["parametros"]["sensibilidade"], r["parametros"]["tempo_morto_ms"]), (0.7, 80))
        self.assertEqual(r["referencia"]["fonte"], "app")
        self.assertEqual(r["referencia"]["casados"], 3)
        self.assertLessEqual(r["referencia"]["maior_diferenca_ms"], 3)
        self.assertIn("apito:", saida)
        self.assertIn("menor split", saida)

    def test_gabarito_csv_vence_o_app(self):
        with tempfile.TemporaryDirectory() as d:
            wav = Path(d) / "t1.wav"
            gravar_wav(wav, Wav(sinal(2.6, SONS)))
            (Path(d) / "g.csv").write_text("arquivo;disparos_s\nt1.wav;1,0 1,25\n", encoding="utf-8")
            codigo, _ = rodar([str(wav), "--gabarito", str(Path(d) / "g.csv"), "--saida-json", str(Path(d) / "r.json")])
            r = json.loads((Path(d) / "r.json").read_text(encoding="utf-8"))["tentativas"][0]
        self.assertEqual(codigo, 0)
        self.assertEqual(r["referencia"]["fonte"], "gabarito")
        self.assertEqual(r["referencia"]["menor_split_real_ms"], 250)
        self.assertEqual(len(r["vizinhos"]), 1)  # o 3º tiro não está no gabarito

    def test_so_documento_resume_os_disparos_guardados(self):
        with tempfile.TemporaryDirectory() as d:
            doc = {"formato": "nicska-backup/1", "percursos": [], "tentativas": [{"id": "t", "disparos_ms": [1480, 1730, 1900]}]}
            (Path(d) / "b.json").write_text(json.dumps(doc), encoding="utf-8")
            codigo, saida = rodar([str(Path(d) / "b.json")])
        self.assertEqual(codigo, 0)
        self.assertIn("menor split: 170 ms", saida)

    def test_arquivo_que_nao_e_wav_vira_erro_e_codigo_1(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "x.wav").write_bytes(b"nada")
            codigo, saida = rodar([str(Path(d) / "x.wav")])
        self.assertEqual(codigo, 1)
        self.assertIn("erro", saida)


if __name__ == "__main__":
    unittest.main()
