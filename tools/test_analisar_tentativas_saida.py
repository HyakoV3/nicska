#!/usr/bin/env python3
"""Caracterização da saída de tools/analisar-tentativas.py: o texto, o JSON e os códigos de saída, byte a byte, para WAVs sintéticos (prende o
comportamento para refatorar sem mudar um número). O esperado mora em test_analisar_tentativas_saida.json.

Uso:  python3 tools/test_analisar_tentativas_saida.py
      python3 tools/test_analisar_tentativas_saida.py --regravar   (só quando a saída mudou DE PROPÓSITO; revise o diff do .json)"""
import contextlib
import hashlib
import io
import json
import struct
import sys
import tempfile
import unittest
from pathlib import Path

from test_analisar_tentativas import SONS, Wav, a, gravar_wav, sinal

SR = 48000
ESPERADO = Path(__file__).resolve().with_suffix(".json")
VIZINHO = SONS + [{"t": 2.4, "tipo": "tiro", "nivel": 0.15}]


def wav_inteiro(x, bits):
    """Os bytes de um WAV de PCM inteiro de 8, 24 ou 32 bits em estéreo (o 16 e o float vêm de gravar_wav); o de 24 usa WAVE_FORMAT_EXTENSIBLE e
    um bloco ímpar."""
    escala = {8: 127, 24: 8388607, 32: 2147483647}[bits]
    amostras = [round(v * escala) for v in x for _ in range(2)]
    dados = bytes(v + 128 for v in amostras) if bits == 8 else b"".join(v.to_bytes(bits // 8, "little", signed=True) for v in amostras)
    extensivel = bits == 24
    cabeca = struct.pack("<HHIIHH", 0xFFFE if extensivel else 1, 2, SR, SR * bits // 4, bits // 4, bits)
    extra = struct.pack("<HHIH", 22, bits, 0, 1) + bytes(14) if extensivel else b""
    impar = b"junk" + struct.pack("<I", 3) + b"abc\x00" if extensivel else b""
    corpo = b"WAVE" + b"fmt " + struct.pack("<I", len(cabeca + extra)) + cabeca + extra + impar + b"data" + struct.pack("<I", len(dados)) + dados
    return b"RIFF" + struct.pack("<I", len(corpo)) + corpo


def rodar(argv, d):
    with contextlib.redirect_stdout(io.StringIO()) as s, contextlib.redirect_stderr(io.StringIO()):
        try:
            codigo = a.principal([v.replace("<d>", str(d)) for v in argv])
        except SystemExit as e:
            codigo = f"SystemExit: {e.code}".replace(str(d), "<d>")
    return codigo, s.getvalue().replace(str(d), "<d>")


def caso_documento_e_gabarito(d):
    gravar_wav(Path(d) / "t1.wav", Wav(sinal(2.6, SONS)))
    gravar_wav(Path(d) / "viz.wav", Wav(sinal(3.0, VIZINHO)))
    sha = {n: hashlib.sha256((Path(d) / n).read_bytes()).hexdigest() for n in ("t1.wav", "viz.wav")}
    doc = {"formato": "nicska/1", "tentativas": [
        {"id": "abc", "data": "d1", "inicio": 5, "editada": True, "disparos_ms": [1000], "audio_sha256": sha["t1.wav"],
         "detector": {"sensibilidade": 0.7, "tempo_morto_ms": 80}},
        {"id": "v", "disparos_ms": [1000, 1250, 1700], "audio_sha256": sha["viz.wav"]}]}
    (Path(d) / "doc.json").write_text(json.dumps(doc), encoding="utf-8")
    (Path(d) / "g.csv").write_text("﻿arquivo;disparos_s\nt1.wav;1,0 1,25\n;3\n", encoding="utf-8")
    return rodar(["<d>/t1.wav", "<d>/viz.wav", "--json", "<d>/doc.json", "--gabarito", "<d>/g.csv", "--saida-json", "<d>/r.json"], d)


def caso_dificil(d):
    """Sem apito, tiro antes do apito, segundo apito, saturação, cauda cortada no fim, apito na amostra 0 e vizinho por nível."""
    sons = {
        "sem_apito": (1.6, [{"t": 0.5, "tipo": "tiro"}, {"t": 1.0, "tipo": "tiro"}]),
        "antes": (2.6, [{"t": 0.2, "tipo": "tiro"}, {"t": 0.7, "tipo": "apito"}, {"t": 1.5, "tipo": "tiro"}, {"t": 1.75, "tipo": "tiro"}]),
        "dois_apitos": (3.0, SONS + [{"t": 2.4, "tipo": "apito"}]),
        "saturado": (2.6, SONS[:2] + [{"t": 1.75, "tipo": "tiro", "nivel": 3.0}]),
        "no_fim": (2.05, SONS),
        "apito_zero": (1.6, [{"t": 0.0, "tipo": "apito"}, {"t": 1.5, "tipo": "tiro"}]),
        "vizinho": (3.0, VIZINHO),
    }
    for nome, (duracao, s) in sons.items():
        gravar_wav(Path(d) / f"{nome}.wav", Wav(sinal(duracao, s)))
    return rodar([f"<d>/{n}.wav" for n in sons] + ["--sensibilidade", "0.6", "--tempo-morto-ms", "60", "--saida-json", "<d>/r.json"], d)


def caso_formatos(d):
    x = sinal(2.2, SONS[:2])
    for bits in (8, 24, 32):
        (Path(d) / f"i{bits}.wav").write_bytes(wav_inteiro(x, bits))
    gravar_wav(Path(d) / "f32.wav", Wav(x, canais=3, flutuante=True))
    (Path(d) / "nada.wav").write_bytes(b"nada")
    (Path(d) / "sem_data.wav").write_bytes(b"RIFF\x0c\x00\x00\x00WAVEjunk\x00\x00\x00\x00")
    (Path(d) / "data_antes.wav").write_bytes(b"RIFF\x0c\x00\x00\x00WAVEdata\x00\x00\x00\x00")
    gravar_wav(Path(d) / "adpcm.wav", Wav(x[:10]))
    adpcm = bytearray((Path(d) / "adpcm.wav").read_bytes())
    adpcm[20] = 2
    (Path(d) / "adpcm.wav").write_bytes(bytes(adpcm))
    nomes = ["i8", "i24", "i32", "f32", "nada", "sem_data", "data_antes", "adpcm", "inexistente"]
    return rodar([f"<d>/{n}.wav" for n in nomes] + ["--frequencia-apito", "2700", "--tolerancia-ms", "5"], d)


def caso_so_documento(d):
    doc = {"formato": "nicska-backup/1", "tentativas": [{"id": "t", "data": "x", "disparos_ms": [1480, 1730, 1900]}, {"disparos_ms": []}, {"id": "u"}]}
    (Path(d) / "b.json").write_text("﻿" + json.dumps(doc), encoding="utf-8")
    return rodar(["<d>/b.json", "--saida-json", "<d>/r.json"], d)


def caso_entradas_invalidas(d):
    gravar_wav(Path(d) / "t1.wav", Wav(sinal(0.2, [])))
    (Path(d) / "outro.json").write_text(json.dumps({"formato": "outra/1"}), encoding="utf-8")
    (Path(d) / "quebrado.json").write_text("{nao", encoding="utf-8")
    (Path(d) / "g.csv").write_text("arquivo;disparos_s\nt1.wav;1,0 x\n", encoding="utf-8")
    return [rodar(argv, d) for argv in (["<d>/outro.json", "<d>/t1.wav"], ["<d>/t1.wav", "--json", "<d>/quebrado.json"],
                                         ["<d>/t1.wav", "--gabarito", "<d>/g.csv"])]


CASOS = (caso_documento_e_gabarito, caso_dificil, caso_formatos, caso_so_documento, caso_entradas_invalidas)


def executar(caso):
    """{"saida": código e texto, "json": o relatório gravado com --saida-json (ou None)}, com o diretório temporário trocado por <d>."""
    with tempfile.TemporaryDirectory() as d:
        resultado = caso(d)
        r = Path(d) / "r.json"
        gravado = r.read_text(encoding="utf-8").replace(str(d), "<d>") if r.exists() else None
    return json.loads(json.dumps({"saida": resultado, "json": gravado}))


class Saida(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.esperado = json.loads(ESPERADO.read_text(encoding="utf-8"))

    def conferir(self, caso):
        self.maxDiff = None
        self.assertEqual(executar(caso), self.esperado[caso.__name__])

    def test_documento_e_gabarito(self):
        self.conferir(caso_documento_e_gabarito)

    def test_casos_dificeis(self):
        self.conferir(caso_dificil)

    def test_formatos_de_wav_e_erros_de_leitura(self):
        self.conferir(caso_formatos)

    def test_so_documento(self):
        self.conferir(caso_so_documento)

    def test_entradas_invalidas_saem_com_a_mensagem(self):
        self.conferir(caso_entradas_invalidas)


if __name__ == "__main__":
    if sys.argv[1:] == ["--regravar"]:
        ESPERADO.write_text(json.dumps({c.__name__: executar(c) for c in CASOS}, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    else:
        unittest.main()
