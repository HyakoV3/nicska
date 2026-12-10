#!/usr/bin/env python3
"""Caracterização de tools/gerar-voz-standby.py, tools/recortar-voz.py e tools/efeitos_voz.py (a voz do aviso do Standby, I-03).

Uso:  python3 tools/test_voz.py            (os testes do recortar-voz.py precisam do numpy; sem ele, ficam de fora)
      python3 tools/test_voz.py --gravar   (mostra as impressões digitais atuais, para atualizar ESPERADO depois de uma mudança DE PROPÓSITO)

O ffmpeg e o espeak-ng são trocados por falsos (scripts Python da biblioteca padrão) que anotam cada chamada (os argumentos e o que veio pela entrada) e
escrevem saídas deterministas: o áudio em PCM s16le cru, a "codificação" Opus como o SHA-256 da entrada. Assim o teste prende, byte a byte e sem depender
da versão do ffmpeg, os comandos montados (filtros, efeitos, presets), as mensagens e os erros. O PCM que o numpy calcula no recorte (corte, fades, nível,
aparo da cauda) é ponto flutuante: outra versão do numpy ou outra CPU (SIMD) pode mudar 1 LSB sem regressão alguma, então ele NÃO entra em hash. O
tamanho entra exato, e as amostras (uma a cada 64) são comparadas com tools/test_voz_pcm.json por diferença máxima de 1 LSB. O que o ffmpeg de verdade
faz com esses comandos não entra aqui.
"""
import base64
import contextlib
import hashlib
import importlib.util
import io
import json
import math
import os
import random
import re
import subprocess
import sys
import tempfile
import unittest
import zlib
from array import array
from pathlib import Path
from unittest import mock

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))


def carregar(nome: str, arquivo: str):
    spec = importlib.util.spec_from_file_location(nome, AQUI / arquivo)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


gerar = carregar("gerar_voz_standby", "gerar-voz-standby.py")
try:
    import numpy

    import audio_voz

    recortar = carregar("recortar_voz", "recortar-voz.py")
except ImportError:
    recortar = None

FFMPEG_FALSO = r'''
import array, base64, hashlib, json, os, shutil, sys, zlib
args = sys.argv[1:]
entrada = sys.stdin.buffer.read() if "-" in args[:-1] else b""
registro = {"prog": "ffmpeg", "args": args, "stdin": hashlib.sha256(entrada).hexdigest() if entrada else None}
if entrada and os.environ.get("FALSO_PCM"):  # PCM em ponto flutuante: só o tamanho exato e as amostras (1 a cada 64) para comparar com tolerância
    registro["stdin"] = len(entrada)
    registro["pcm"] = base64.b64encode(zlib.compress(array.array("h", array.array("h", entrada)[::64]).tobytes())).decode()
with open(os.environ["FALSO_LOG"], "a") as f:
    f.write(json.dumps(registro) + "\n")
fonte, destino = args[args.index("-i") + 1], args[-1]
if destino == "-":  # decodificar para f32le na saída padrão (o ler() do recortar-voz.py)
    pcm = array.array("h", open(fonte, "rb").read())
    sys.stdout.buffer.write(array.array("f", [v / 32768 for v in pcm]).tobytes())
elif fonte == "-":
    open(destino, "wb").write(entrada)
elif "libopus" in args:
    open(destino, "w").write(hashlib.sha256(open(fonte, "rb").read()).hexdigest())
else:
    shutil.copyfile(fonte, destino)
'''

ESPEAK_FALSO = r'''
import array, hashlib, json, os, sys
args = sys.argv[1:]
with open(os.environ["FALSO_LOG"], "a") as f:
    f.write(json.dumps({"prog": "espeak", "args": args}) + "\n")
semente = hashlib.sha256(" ".join(args[:-3]).encode()).digest()
open(args[args.index("-w") + 1], "wb").write(array.array("h", [(semente[i % 32] - 128) * 100 for i in range(480)]).tobytes())
'''

ARQUIVO_PCM = AQUI / "test_voz_pcm.json"
REFERENCIA_PCM: dict[str, list[str]] = {}
ESPERADO = {
    "gerar_padrao": "48b91b7ca3bc39f42fa2ddd81d74c7676b40208fdbf65a88e14a17ddcc247744",
    "gerar_so_sem_efeitos": "854cf2c73f64f6107254756dd7140d7706d966facff618df3c5a8b3518abe21d",
    "gerar_espeak_data": "a7703c531e77491b48f51b28381072e63721d8900f80f3a9610ad3c477532d1d",
    "recortar_padrao": "84d8a9ac3b239c4c83fe8228b46495d4d35136f764a50a8c709d4d5b227c6cc5",
    "recortar_opcoes_leve": "a96938e2d0cd40376f3e8662038357ffd367d4c6bd04e27cf2ab48135e8bb5c5",
    "recortar_marcante": "fe9a48caaada137aa579ac52a8bfd2dd564926767514c53659267996e25c491b",
}


def sinal_sintetico(semente: int = 7) -> array:
    """2 s a 48 kHz em s16: ruído baixo, um estalo de 20 ms em 0,5 s e uma 'fala' (dois tons com pausa de 100 ms) de 0,9 s a 1,5 s."""
    r = random.Random(semente)
    x = []
    for n in range(96000):
        t = n / 48000
        v = (r.random() - 0.5) * 0.002
        if 0.5 <= t < 0.52:
            v += 0.3 * (1 if n % 2 else -1)
        if 0.9 <= t < 1.15 or 1.25 <= t < 1.5:
            v += 0.6 * math.sin(2 * math.pi * 220 * t) + 0.2 * math.sin(2 * math.pi * 1300 * t)
        x.append(max(-32768, min(32767, round(v * 32767))))
    a = array("h", x)
    if sys.byteorder == "big":
        a.byteswap()
    return a


class Ambiente:
    """Pasta temporária com o ffmpeg e o espeak-ng falsos no PATH e o registro das chamadas."""

    def __init__(self, tmp: Path, com_espeak: bool = True):
        self.tmp, self.log, self.pcm = tmp, tmp / "chamadas.jsonl", False
        bin_ = tmp / "bin"
        bin_.mkdir()
        progs = {"ffmpeg": FFMPEG_FALSO} | ({"espeak-ng": ESPEAK_FALSO} if com_espeak else {})
        for nome, corpo in progs.items():
            p = bin_ / nome
            p.write_text(f"#!{sys.executable}\n{corpo}")
            p.chmod(0o755)
        (tmp / "tmp").mkdir()
        self.env = {"PATH": str(bin_), "FALSO_LOG": str(self.log), "TMPDIR": str(tmp / "tmp")}

    def aproximado(self) -> "Ambiente":
        """Para o PCM em ponto flutuante do recortar-voz.py: o registro leva as amostras para comparar com tolerância, e não o hash."""
        self.pcm = True
        self.env["FALSO_PCM"] = "1"
        return self

    def rodar(self, principal, argv: list[str]) -> dict:
        """Roda principal(argv) e devolve o registro: chamadas, saída padrão, código e as impressões digitais dos arquivos gerados."""
        out = io.StringIO()
        env = {k: v for k, v in os.environ.items() if k not in ("ESPEAK_NG", "ESPEAK_DATA")} | self.env
        with mock.patch.dict(os.environ, env, clear=True), mock.patch.object(tempfile, "tempdir", None), contextlib.redirect_stdout(out):
            codigo = principal(argv)
        chamadas = [json.loads(linha) for linha in self.log.read_text().splitlines()] if self.log.exists() else []
        saida = self.tmp / "saida"
        pcm = [c.pop("pcm") for c in chamadas if "pcm" in c]
        # com PCM em ponto flutuante só o tamanho dos arquivos é exato (o .ogg falso é o SHA-256 do .wav, que traz o ponto flutuante)
        resumo = (lambda p: p.stat().st_size) if self.pcm else (lambda p: hashlib.sha256(p.read_bytes()).hexdigest())
        arquivos = {p.name: resumo(p) for p in sorted(saida.iterdir())} if saida.exists() else {}
        return self.normalizar({"codigo": codigo, "stdout": out.getvalue(), "chamadas": chamadas, "arquivos": arquivos}) | ({"_pcm": pcm} if self.pcm else {})

    def normalizar(self, registro: dict) -> dict:
        texto = json.dumps(registro, ensure_ascii=False, sort_keys=True)
        texto = texto.replace(str(self.tmp), "<T>")
        texto = re.sub(r"<T>/tmp/tmp[A-Za-z0-9_]+", "<T>/tmp/<X>", texto)
        return json.loads(texto)


def digital(registro: dict) -> str:
    return hashlib.sha256(json.dumps({k: v for k, v in registro.items() if k != "_pcm"}, ensure_ascii=False, sort_keys=True).encode()).hexdigest()


class Caso(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)

    def tearDown(self):
        self._tmp.cleanup()

    def conferir(self, nome: str, registro: dict):
        if GRAVAR:
            print(f'\n    "{nome}": "{digital(registro)}",')
            if "_pcm" in registro:
                REFERENCIA_PCM[nome] = registro["_pcm"]
            return
        self.assertEqual(digital(registro), ESPERADO[nome], json.dumps(registro, ensure_ascii=False, indent=1))
        if "_pcm" in registro:
            self.conferir_pcm(nome, registro["_pcm"])

    def conferir_pcm(self, nome: str, pcm: list[str]):
        """As amostras do PCM contra o arquivo de referência, com tolerância de 1 LSB (ponto flutuante muda com a versão do numpy e com a CPU)."""
        esperado = json.loads(ARQUIVO_PCM.read_text())[nome]
        self.assertEqual(len(pcm), len(esperado), f"{nome}: número de gravações de PCM")
        for i, (obtido, ref) in enumerate(zip(pcm, esperado)):
            a, b = (numpy.frombuffer(zlib.decompress(base64.b64decode(x)), dtype="<i2").astype(int) for x in (obtido, ref))
            self.assertEqual(len(a), len(b), f"{nome}[{i}]: tamanho do PCM")
            self.assertLessEqual(int(numpy.abs(a - b).max()), 1, f"{nome}[{i}]: diferença máxima de PCM passou de 1 LSB")


class GerarVozStandby(Caso):
    def test_todas_as_variantes_com_efeitos(self):
        r = Ambiente(self.tmp).rodar(gerar.principal, [str(self.tmp / "saida")])
        self.assertEqual(r["codigo"], 0)
        self.assertEqual(r["stdout"].splitlines()[0], "A: sargento: grave, 8 kHz, 8 bits -> <T>/saida/voz-standby-A.ogg")
        self.assertEqual(sorted(r["arquivos"]), [f"voz-standby-{i}.{e}" for i in "ABC" for e in ("ogg", "wav")])
        self.conferir("gerar_padrao", r)

    def test_so_algumas_variantes_sem_efeitos_e_outro_texto(self):
        r = Ambiente(self.tmp).rodar(gerar.principal, [str(self.tmp / "saida"), "--so", "c, a", "--sem-efeitos", "--texto", "Reload"])
        self.assertEqual([linha[0] for linha in r["stdout"].splitlines()], ["C", "A"])
        self.assertIn("alimiter=limit=0.97", r["chamadas"][1]["args"][4])
        self.conferir("gerar_so_sem_efeitos", r)

    def test_espeak_por_variavel_e_pasta_de_dados(self):
        ambiente = Ambiente(self.tmp)
        ambiente.env |= {"ESPEAK_NG": str(self.tmp / "bin" / "espeak-ng"), "ESPEAK_DATA": "/opt/es/espeak-ng-data"}
        r = ambiente.rodar(gerar.principal, [str(self.tmp / "saida"), "--so", "B"])
        self.assertEqual(r["chamadas"][0]["args"][0], "--path=/opt/es")
        self.conferir("gerar_espeak_data", r)

    def test_variante_desconhecida_encerra_antes_de_criar_a_saida(self):
        with self.assertRaises(SystemExit) as e:
            Ambiente(self.tmp).rodar(gerar.principal, [str(self.tmp / "saida"), "--so", "A,X,Y"])
        self.assertEqual(str(e.exception.code), "variante desconhecida: X (há A, B, C)")
        self.assertFalse((self.tmp / "saida").exists())

    def test_falha_do_programa_mostra_o_stderr_e_sai_com_o_mesmo_codigo(self):
        erro = subprocess.CalledProcessError(3, ["ffmpeg", "-i", "x"], stderr="Invalid data found\n".encode())
        stderr = io.StringIO()
        with mock.patch.object(subprocess, "run", side_effect=erro), contextlib.redirect_stderr(stderr), self.assertRaises(SystemExit) as e:
            gerar.rodar(["ffmpeg", "-i", "x"])
        self.assertEqual(e.exception.code, 3)
        self.assertIn("Invalid data found", stderr.getvalue())
        self.assertIn("ffmpeg", stderr.getvalue())

    def test_sem_espeak_encerra_com_a_dica(self):
        with self.assertRaises(SystemExit) as e:
            Ambiente(self.tmp, com_espeak=False).rodar(gerar.principal, [str(self.tmp / "saida")])
        self.assertEqual(str(e.exception.code), "espeak-ng não encontrado: instale-o ou aponte ESPEAK_NG (ver o topo deste arquivo)")


@unittest.skipIf(recortar is None, "sem numpy")
class RecortarVoz(Caso):
    def entrada(self, nome: str = "fala.raw", sinal: array | None = None) -> Path:
        p = self.tmp / nome
        p.write_bytes((sinal_sintetico() if sinal is None else sinal).tobytes())
        return p

    def test_padrao_ignora_o_estalo_e_acha_a_fala(self):
        r = Ambiente(self.tmp).aproximado().rodar(recortar.principal, [str(self.tmp / "saida"), f"voz={self.entrada()}"])
        self.assertTrue(r["stdout"].startswith("voz: fala de 0.9"), r["stdout"])
        self.assertIn("2 trecho(s)", r["stdout"])
        self.conferir("recortar_padrao", r)

    def test_opcoes_e_efeito_leve_em_duas_entradas(self):
        e = self.entrada()
        argv = [str(self.tmp / "saida"), f"um={e}", f"dois={e}", "--pre-ms", "20", "--cauda-ms", "120", "--pico-db", "-3", "--efeitos", "leve"]
        r = Ambiente(self.tmp).aproximado().rodar(recortar.principal, argv)
        self.assertEqual(len(r["stdout"].splitlines()), 2)
        self.conferir("recortar_opcoes_leve", r)

    def test_efeito_marcante(self):
        r = Ambiente(self.tmp).aproximado().rodar(recortar.principal, [str(self.tmp / "saida"), f"voz={self.entrada()}", "--efeitos", "marcante"])
        self.assertIn("decays=0.5|0.3|0.15", json.dumps(r["chamadas"]))
        self.conferir("recortar_marcante", r)

    def test_entrada_sem_nome_encerra(self):
        with self.assertRaises(SystemExit) as e:
            Ambiente(self.tmp).aproximado().rodar(recortar.principal, [str(self.tmp / "saida"), "fala.wav"])
        self.assertEqual(str(e.exception.code), "use NOME=arquivo (veio 'fala.wav')")

    def test_padroes_do_argparse_vem_do_opcoes(self):
        a = recortar.argumentos(["saida", "nome=arq.wav"])
        self.assertEqual((a.pre_ms, a.cauda_ms, a.pico_db), (8, 80, -1))
        self.assertEqual({k: getattr(a, k) for k in ("pre_ms", "cauda_ms", "pico_db")}, {k: v for k, v in recortar.Opcoes._field_defaults.items() if k != "efeitos"})

    def test_fade_out_com_cauda_zero_ou_sinal_vazio_nao_quebra(self):
        y = numpy.ones(10, dtype=numpy.float32)
        audio_voz.fade_out(y, 0)
        self.assertEqual(y.tolist(), [1.0] * 10)
        vazio = numpy.zeros(0, dtype=numpy.float32)
        audio_voz.fade_out(vazio, 5)
        self.assertEqual(len(vazio), 0)

    def test_cauda_zero_no_recorte(self):
        r = Ambiente(self.tmp).aproximado().rodar(recortar.principal, [str(self.tmp / "saida"), f"voz={self.entrada()}", "--cauda-ms", "0"])
        self.assertTrue(r["stdout"].startswith("voz: fala de 0.9"), r["stdout"])

    def test_silencio_encerra(self):
        with self.assertRaises(SystemExit) as e:
            Ambiente(self.tmp).aproximado().rodar(recortar.principal, [str(self.tmp / "saida"), f"voz={self.entrada(sinal=array('h', [0] * 48000))}"])
        self.assertEqual(str(e.exception.code), "não achei fala nesta gravação (nada passa do piso de ruído)")


GRAVAR = "--gravar" in sys.argv
if __name__ == "__main__":
    try:
        unittest.main(argv=[a for a in sys.argv if a != "--gravar"])
    finally:
        if GRAVAR and REFERENCIA_PCM:
            ARQUIVO_PCM.write_text(json.dumps(REFERENCIA_PCM, indent=1, sort_keys=True) + "\n")
