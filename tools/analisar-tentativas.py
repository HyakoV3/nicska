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
import csv
import hashlib
import json
import math
import shutil
import statistics
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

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

# --- Só desta ferramenta (medidas do relatório, não mudam o que o detector conta) ---------------------------------------------------------------
JANELA_PICO_S = 0.02  # o pico de um tiro é procurado nos 20 ms depois do início
FRACAO_SUBIDA = 0.9  # a subida vai do início até o envelope chegar a 90% do pico
FRACAO_CAUDA = 0.1  # a cauda (eco) vai do pico até o envelope cair a 10% dele (−20 dB)
SATURACAO = 0.99  # |amostra| a partir da qual conta como saturada
SUSPEITO_VIZINHO_DB = -10.0  # sem gabarito, um disparo 10 dB abaixo da mediana dos picos é suspeito de ser de outra baia
VARREDURA_HZ = (1000, 5000, 10)  # varredura do Goertzel para achar a frequência real do apito


def js_round(x: float) -> int:
    """Math.round do JavaScript (meio para cima), não o arredondamento bancário do Python."""
    return math.floor(x + 0.5)


def piso_de_nivel(sensibilidade: float) -> float:
    """pisoDeNivel de detector.ts: 0,6 vale 0,05; 1 vale o mínimo de 0,01."""
    s = sensibilidade if isinstance(sensibilidade, (int, float)) and math.isfinite(sensibilidade) else SENSIBILIDADE_PADRAO
    s = min(1.0, max(0.0, s))
    return max(0.01, 0.125 * (1 - s))


def goertzel(x, ini: int, fim: int, frequencia: float, taxa: float) -> float:
    """|X|² de Goertzel de x[ini, fim) numa frequência."""
    w = 2 * math.pi * frequencia / taxa
    c = 2 * math.cos(w)
    s1 = s2 = 0.0
    for i in range(ini, fim):
        s0 = x[i] + c * s1 - s2
        s2 = s1
        s1 = s0
    return s1 * s1 + s2 * s2 - c * s1 * s2


def fracao_de_tom(x, ini: int, fim: int, frequencia: float, taxa: float) -> float:
    """fracaoDeTom de detector.ts: fração da energia de x[ini, fim) perto de `frequencia` (soma ±50 Hz)."""
    n = fim - ini
    if n <= 0:
        return 0.0
    energia = sum(x[i] * x[i] for i in range(ini, fim))
    if energia <= 1e-12:
        return 0.0
    tom = sum(goertzel(x, ini, fim, frequencia + d, taxa) for d in DESVIOS_TOM_HZ)
    return min(1.0, 2 * tom / (n * energia))


class Detector:
    """Cópia de `Detector` + `analisar` de detector.ts, rodando sobre o áudio inteiro. Guarda o envelope e a cauda de todas as amostras e, para
    cada disparo, o limiar que ele venceu (o relatório precisa disso; o detector do app não guarda)."""

    def __init__(self, taxa: int, sensibilidade=SENSIBILIDADE_PADRAO, tempo_morto_ms=TEMPO_MORTO_MS_PADRAO,
                 frequencia_apito=FREQUENCIA_APITO_PADRAO, esperar_apito=True):
        self.taxa = taxa
        self.sensibilidade = sensibilidade
        self.tempo_morto_ms = tempo_morto_ms
        self.frequencia_apito = frequencia_apito
        self.esperar_apito = esperar_apito
        self.piso = piso_de_nivel(sensibilidade)
        self.janela_env = max(1, js_round(taxa * JANELA_ENVELOPE_S))
        self.tam_hist = math.ceil(taxa * HISTORICO_S)
        self.tam_conf = js_round(taxa * CONFIRMACAO_S)
        self.tam_tom = js_round(taxa * JANELA_TOM_S)
        self.passo_tom = max(1, js_round(taxa * PASSO_TOM_S))
        self.morto = js_round(taxa * tempo_morto_ms / 1000)
        self.decaimento = math.exp(-1 / (TAU_CAUDA_S * taxa))
        self.atraso_cauda = max(1, js_round(taxa * ATRASO_CAUDA_S))

    def _env(self, env: list, i: int, n: int) -> float:
        """O envelope como o buffer circular do TypeScript o lê: um índice ainda não escrito devolve o de `tam_hist` amostras atrás (ou 0)."""
        if i < n:
            return env[i]
        j = i - self.tam_hist
        return env[j] if j >= 0 else 0.0

    def _inicio_do_som(self, env: list, c: int, limite: int, n: int) -> int:
        fim_pico = min(n - 1, c + js_round(self.taxa * 0.005))
        pico = 0.0
        for i in range(max(0, c - 1), fim_pico + 1):
            pico = max(pico, self._env(env, i, n))
        minimo = max(0, n - self.tam_hist)
        j = c
        while j > minimo and c - j < limite and self._env(env, j - 1, n) > FRACAO_INICIO * pico:
            j -= 1
        return j

    def analisar(self, x) -> dict:
        taxa = self.taxa
        J = self.janela_env
        quadrados = [0.0] * J
        soma = 0.0
        cauda = 0.0
        ultimo = -math.inf
        candidato = None  # (n, resolver_em, limiar, env)
        apito_achado = False
        proximo_tom = self.tam_tom
        hits = 0
        env: list[float] = []
        caudas: list[float] = []
        apito = None
        disparos: list[dict] = []
        descartados_tom: list[dict] = []
        piso, decaimento, atraso, morto = self.piso, self.decaimento, self.atraso_cauda, self.morto
        sqrt = math.sqrt
        for n, v in enumerate(x):
            q = v * v
            pos = n % J
            soma += q - quadrados[pos]
            quadrados[pos] = q
            e = sqrt(max(0.0, soma) / J)
            env.append(e)
            cauda_antes = caudas[n - atraso] if n >= atraso else cauda
            if candidato is None and e > piso and e > SUBIDA * cauda_antes and n - ultimo > morto:
                candidato = (n, n + self.tam_conf, max(piso, SUBIDA * cauda_antes), e)
                ultimo = n
            cauda = max(e, cauda * decaimento)
            caudas.append(cauda)
            N = n + 1
            if candidato is not None and N > candidato[1]:
                c_n, _, limiar, e_c = candidato
                candidato = None
                inicio = self._inicio_do_som(env, c_n, js_round(taxa * 0.006), N)
                tom = fracao_de_tom(x, max(inicio, N - self.tam_hist), N, self.frequencia_apito, taxa)
                info = {"amostra": inicio, "detectado_em": c_n, "limiar": limiar, "env_no_disparo": e_c, "tom": tom}
                if tom >= FRACAO_TOM:
                    if self.esperar_apito and not apito_achado:
                        apito_achado = True
                        apito = {"amostra": inicio, "por": "subida"}
                    else:
                        descartados_tom.append(info)
                else:
                    disparos.append(info)
            if self.esperar_apito and not apito_achado and N >= proximo_tom:
                proximo_tom += self.passo_tom
                fim = N
                ini = fim - self.tam_tom
                energia = 0.0
                for i in range(ini, fim):
                    energia += x[i] * x[i]
                nivel = sqrt(energia / self.tam_tom)
                tom = fracao_de_tom(x, ini, fim, self.frequencia_apito, taxa) if nivel >= NIVEL_MINIMO_TOM else 0.0
                hits = hits + 1 if tom >= FRACAO_TOM else 0
                if hits >= HITS_PARA_APITO:
                    apito_achado = True
                    primeiro = fim - (hits - 1) * self.passo_tom
                    pico = 0.0
                    for i in range(max(0, primeiro - self.tam_tom), fim + 1):
                        pico = max(pico, self._env(env, i, N))
                    minimo = max(0, N - self.tam_hist)
                    j = fim - 1
                    while j > minimo and self._env(env, j - 1, N) > FRACAO_INICIO * pico:
                        j -= 1
                    apito = {"amostra": j, "por": "tom"}
                    candidato = None  # um candidato aberto sobre este mesmo tom não é tiro
        return {"apito": apito, "disparos": disparos, "descartados_tom": descartados_tom, "envelope": env, "cauda": caudas}


# --- Leitura do áudio ----------------------------------------------------------------------------------------------------------------------------

def ler_wav(caminho: Path) -> tuple[list[float], int, int]:
    """(amostras mono de −1 a 1, taxa, canais originais). PCM inteiro de 8/16/24/32 bits ou float de 32/64 bits (WAVE_FORMAT_EXTENSIBLE incluído)."""
    b = caminho.read_bytes()
    if len(b) < 12 or b[:4] != b"RIFF" or b[8:12] != b"WAVE":
        raise ValueError(f"{caminho}: não é WAV (RIFF/WAVE)")
    fmt = None
    pos = 12
    while pos + 8 <= len(b):
        ident = b[pos:pos + 4]
        tam = struct.unpack_from("<I", b, pos + 4)[0]
        corpo = b[pos + 8:pos + 8 + tam]
        if ident == b"fmt ":
            formato, canais, taxa = struct.unpack_from("<HHI", corpo, 0)
            bits = struct.unpack_from("<H", corpo, 14)[0]
            if formato == 0xFFFE and len(corpo) >= 26:
                formato = struct.unpack_from("<H", corpo, 24)[0]
            fmt = (formato, canais, taxa, bits)
        elif ident == b"data":
            if fmt is None:
                raise ValueError(f"{caminho}: bloco data antes do fmt")
            formato, canais, taxa, bits = fmt
            largura = bits // 8
            quadro = largura * canais
            n = len(corpo) // quadro
            corpo = corpo[:n * quadro]
            if formato == 3 and bits in (32, 64):
                brutos = list(struct.unpack(f"<{n * canais}{'f' if bits == 32 else 'd'}", corpo))
            elif formato == 1 and bits == 8:
                brutos = [(v - 128) / 128 for v in corpo]
            elif formato == 1 and bits == 16:
                brutos = [v / 32768 for v in struct.unpack(f"<{n * canais}h", corpo)]
            elif formato == 1 and bits == 32:
                brutos = [v / 2147483648 for v in struct.unpack(f"<{n * canais}i", corpo)]
            elif formato == 1 and bits == 24:
                brutos = [int.from_bytes(corpo[i:i + 3], "little", signed=True) / 8388608 for i in range(0, len(corpo), 3)]
            else:
                raise ValueError(f"{caminho}: WAV não suportado (formato {formato}, {bits} bits)")
            if canais == 1:
                return brutos, taxa, 1
            return [sum(brutos[i:i + canais]) / canais for i in range(0, len(brutos), canais)], taxa, canais
        pos += 8 + tam + (tam & 1)
    raise ValueError(f"{caminho}: sem bloco data")


def ler_audio(caminho: Path) -> tuple[list[float], int, int]:
    """WAV direto; o resto (Opus em .ogg/.webm, AAC em .m4a/.mp4) passa pelo ffmpeg para WAV mono de 48 kHz."""
    if caminho.suffix.lower() == ".wav":
        return ler_wav(caminho)
    if not shutil.which("ffmpeg"):
        raise ValueError(f"{caminho}: só WAV é lido direto; para {caminho.suffix} instale o ffmpeg (ou converta: ffmpeg -i ARQ -ac 1 -ar 48000 -c:a pcm_s16le saida.wav)")
    with tempfile.TemporaryDirectory() as d:
        saida = Path(d) / "a.wav"
        r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(caminho), "-vn", "-ac", "1", "-ar", "48000", "-c:a", "pcm_s16le", str(saida)],
                           capture_output=True, text=True)
        if r.returncode != 0:
            raise ValueError(f"{caminho}: o ffmpeg falhou: {r.stderr.strip()}")
        return ler_wav(saida)


# --- Medidas -------------------------------------------------------------------------------------------------------------------------------------

def db(v: float) -> float | None:
    """dBFS (0 dB = fundo de escala); None para zero."""
    return round(20 * math.log10(v), 1) if v > 0 else None


def medir_apito(x, env, taxa: int, inicio: int, frequencia: float) -> dict:
    fim = min(len(x), inicio + js_round(taxa * DURACAO_APITO_S))
    janela = js_round(taxa * JANELA_TOM_S)
    passo = max(1, js_round(taxa * PASSO_TOM_S))
    # duração do tom: janelas de 20 ms a cada 2,5 ms, desde o início, enquanto a fração do tom fica acima do limiar do detector
    i = inicio
    while i + janela <= len(x) and fracao_de_tom(x, i, i + janela, frequencia, taxa) >= FRACAO_TOM:
        i += passo
    duracao = (i - inicio + janela) / taxa if i > inicio else 0.0
    # a fração do tom como o detector a vê: janelas de 20 ms (bins de ~50 Hz) ao longo do apito, e a mediana delas. Uma janela só de 0,5 s
    # teria bins de 2 Hz e um tom 10 Hz fora da frequência pareceria não estar lá.
    fracoes = [fracao_de_tom(x, i, i + janela, frequencia, taxa) for i in range(inicio, max(inicio + 1, fim - janela + 1), passo * 4) if i + janela <= len(x)]
    # frequência real: o bin de maior energia numa varredura de 10 em 10 Hz (Goertzel de uma frequência só) nos primeiros 100 ms
    ini_v = inicio
    fim_v = min(len(x), inicio + js_round(taxa * 0.1))
    a, b, p = VARREDURA_HZ
    melhor = max(range(a, min(b, taxa // 2) + 1, p), key=lambda f: goertzel(x, ini_v, fim_v, f, taxa)) if fim_v > ini_v else None
    pico = max(env[inicio:fim], default=0.0)
    return {
        "inicio_s": round(inicio / taxa, 4),
        "fracao_tom": round(statistics.median(fracoes), 3) if fracoes else 0.0,
        "frequencia_medida_hz": melhor,
        "duracao_tom_s": round(duracao, 3),
        "pico_envelope": round(pico, 4),
        "pico_dbfs": db(pico),
    }


def medir_disparos(x, env, taxa: int, disparos: list[dict]) -> list[dict]:
    """Pico, subida, saturação e cauda de cada disparo (a cauda para no disparo seguinte)."""
    janela = js_round(taxa * JANELA_PICO_S)
    saida = []
    for k, d in enumerate(disparos):
        ini = d["amostra"]
        prox = disparos[k + 1]["amostra"] if k + 1 < len(disparos) else len(x)
        fim_pico = min(ini + janela, prox, len(x))
        trecho = env[ini:fim_pico] or [env[ini] if ini < len(env) else 0.0]
        pico = max(trecho)
        i_pico = ini + trecho.index(pico)
        alvo = FRACAO_SUBIDA * pico
        i_sub = next((i for i in range(ini, fim_pico) if env[i] >= alvo), i_pico)
        pico_amostra = max((abs(x[i]) for i in range(ini, fim_pico)), default=0.0)
        saturadas = sum(1 for i in range(ini, fim_pico) if abs(x[i]) >= SATURACAO)
        i_cauda = next((i for i in range(i_pico, prox) if env[i] < FRACAO_CAUDA * pico), None)
        saida.append({
            "s": round(ini / taxa, 4),
            "limiar": round(d["limiar"], 4),
            # quantas vezes o pico passou do limiar que o disparo venceu (perto de 1 = por pouco não foi contado)
            "margem": round(pico / d["limiar"], 2) if d["limiar"] > 0 else None,
            "tom": round(d["tom"], 3),
            "pico_envelope": round(pico, 4),
            "pico_dbfs": db(pico),
            "pico_amostra": round(pico_amostra, 4),
            "saturadas": saturadas,
            "subida_ms": round((i_sub - ini) / taxa * 1000, 2),
            "cauda_ms": round((i_cauda - i_pico) / taxa * 1000, 1) if i_cauda is not None else None,
            "cauda_cortada": i_cauda is None,
        })
    picos = [m["pico_envelope"] for m in saida if m["pico_envelope"] > 0]
    mediana = statistics.median(picos) if picos else 0.0
    for m in saida:
        m["nivel_rel_db"] = round(20 * math.log10(m["pico_envelope"] / mediana), 1) if mediana > 0 and m["pico_envelope"] > 0 else None
    return saida


def casar(detectados_ms: list[int], ref_ms: list[int], tolerancia_ms: int) -> tuple[list[tuple[int, int]], list[int], list[int]]:
    """Casa cada disparo de referência com o detectado mais perto (dentro da tolerância, cada um usado uma vez).
    Devolve (pares (índice detectado, índice ref)), índices perdidos da referência, índices extras dos detectados."""
    candidatos = sorted((abs(d - r), i, j) for i, d in enumerate(detectados_ms) for j, r in enumerate(ref_ms) if abs(d - r) <= tolerancia_ms)
    usados_d, usados_r, pares = set(), set(), []
    for _, i, j in candidatos:
        if i not in usados_d and j not in usados_r:
            usados_d.add(i)
            usados_r.add(j)
            pares.append((i, j))
    pares.sort()
    return pares, [j for j in range(len(ref_ms)) if j not in usados_r], [i for i in range(len(detectados_ms)) if i not in usados_d]


def splits(ms: list[int]) -> list[int]:
    return [b - a for a, b in zip(ms, ms[1:])]


def analisar_audio(x: list[float], taxa: int, sensibilidade=SENSIBILIDADE_PADRAO, tempo_morto_ms=TEMPO_MORTO_MS_PADRAO,
                   frequencia_apito=FREQUENCIA_APITO_PADRAO, referencia_ms: list[int] | None = None, fonte_referencia: str | None = None,
                   tolerancia_ms: int = 20) -> dict:
    """O relatório de UMA tentativa (sem os campos de arquivo)."""
    det = Detector(taxa, sensibilidade, tempo_morto_ms, frequencia_apito)
    r = det.analisar(x)
    env = r["envelope"]
    apito = r["apito"]
    zero = apito["amostra"] if apito else None
    antes = env[:zero] if zero else env  # sem apito (ou apito na amostra 0), o fundo é medido no arquivo todo
    medidas = medir_disparos(x, env, taxa, r["disparos"])
    for m, d in zip(medidas, r["disparos"]):
        m["ms"] = js_round((d["amostra"] - zero) / taxa * 1000) if zero is not None else None
    validos = [m for m in medidas if zero is None or m["ms"] >= 0]
    ms = [m["ms"] if zero is not None else js_round(m["s"] * 1000) for m in validos]
    sp = splits(ms)
    rel = {
        "taxa": taxa,
        "duracao_s": round(len(x) / taxa, 3),
        "parametros": {
            "sensibilidade": sensibilidade, "tempo_morto_ms": tempo_morto_ms, "frequencia_apito": frequencia_apito,
            "piso": round(det.piso, 4), "subida": SUBIDA, "tau_cauda_s": TAU_CAUDA_S, "janela_envelope_ms": JANELA_ENVELOPE_S * 1000,
        },
        "envelope": {
            "ruido_fundo": round(statistics.median(antes), 5) if antes else None,
            "ruido_fundo_dbfs": db(statistics.median(antes)) if antes else None,
            "pico": round(max(env, default=0.0), 4),
            "pico_dbfs": db(max(env, default=0.0)),
        },
        "apito": ({**medir_apito(x, env, taxa, zero, frequencia_apito), "por": apito["por"]} if apito else None),
        "zero": "apito" if zero is not None else "inicio_do_arquivo",
        "disparos": validos,
        "antes_do_apito": [m for m in medidas if m not in validos],
        "tons_ignorados": len(r["descartados_tom"]),
        "disparos_ms": ms,
        "splits_ms": sp,
        "menor_split_ms": min(sp) if sp else None,
        "folga_tempo_morto_ms": (min(sp) - tempo_morto_ms) if sp else None,
    }
    abaixo = [m for m in validos if m["nivel_rel_db"] is not None and m["nivel_rel_db"] <= SUSPEITO_VIZINHO_DB]
    if referencia_ms is not None:
        pares, perdidos, extras = casar(ms, referencia_ms, tolerancia_ms)
        difs = [ms[i] - referencia_ms[j] for i, j in pares]
        rel["referencia"] = {
            "fonte": fonte_referencia,
            "disparos_ms": referencia_ms,
            "tolerancia_ms": tolerancia_ms,
            "casados": len(pares),
            "diferencas_ms": difs,
            "maior_diferenca_ms": max((abs(d) for d in difs), default=None),
            "perdidos_ms": [referencia_ms[j] for j in perdidos],
            "menor_split_real_ms": min(splits(referencia_ms)) if len(referencia_ms) > 1 else None,
        }
        # com referência, o que o detector achou e ela não tem é ruído alheio: o nível deles é o "nível dos vizinhos"
        rel["vizinhos"] = [{"ms": ms[i], "nivel_rel_db": validos[i]["nivel_rel_db"], "pico_dbfs": validos[i]["pico_dbfs"]} for i in extras]
        rel["vizinhos_por"] = "referencia"
    else:
        rel["vizinhos"] = [{"ms": m["ms"] if zero is not None else js_round(m["s"] * 1000), "nivel_rel_db": m["nivel_rel_db"], "pico_dbfs": m["pico_dbfs"]} for m in abaixo]
        rel["vizinhos_por"] = "suspeita_por_nivel"
    return rel


# --- Documento do app ----------------------------------------------------------------------------------------------------------------------------

def tentativas_do_documento(caminho: Path) -> list[dict]:
    doc = json.loads(caminho.read_text(encoding="utf-8-sig"))
    formato = str(doc.get("formato", ""))
    if not (formato.startswith("nicska/") or formato.startswith("nicska-backup/")):
        raise ValueError(f"{caminho}: não é um documento do Nicska (nicska/1 ou nicska-backup/1)")
    return list(doc.get("tentativas") or [])


def ler_segundos(texto: str) -> list[int]:
    return [js_round(float(t.replace(",", ".")) * 1000) for t in texto.split()]


def ler_gabarito(caminho: Path) -> dict[str, list[int]]:
    g = {}
    with caminho.open(newline="", encoding="utf-8-sig") as f:
        for i, r in enumerate(csv.DictReader(f, delimiter=";"), start=2):
            if not r.get("arquivo"):
                continue
            try:
                g[Path(r["arquivo"].strip()).name] = ler_segundos(r.get("disparos_s") or "")
            except ValueError as e:
                raise SystemExit(f"{caminho}, linha {i}: {e}")
    return g


# --- Relatório em texto --------------------------------------------------------------------------------------------------------------------------

def _n(v, fmt="{}", nada="-"):
    return nada if v is None else fmt.format(v)


def texto(rel: dict) -> str:
    L = [f"== {rel['arquivo']}"]
    if "erro" in rel:
        return "\n".join(L + [f"   erro: {rel['erro']}"])
    if rel.get("so_documento"):
        t = rel["tentativa"]
        L.append(f"   tentativa {t['id']} (sem áudio: só o que o app guardou)")
        L.append(f"   disparos: {len(rel['disparos_ms'])}   menor split: {_n(rel['menor_split_ms'], '{} ms')}   splits: {' '.join(map(str, rel['splits_ms'])) or '-'}")
        return "\n".join(L)
    p, e = rel["parametros"], rel["envelope"]
    L.append(f"   {rel['taxa']} Hz, {rel['duracao_s']} s, sha256 {rel['sha256'][:12]}…" + (f", tentativa {rel['tentativa']['id']}" if rel.get("tentativa") else ""))
    L.append(f"   detector: sensibilidade {p['sensibilidade']} (piso {p['piso']}), subida {p['subida']}× a cauda (τ {p['tau_cauda_s'] * 1000:g} ms), tempo morto {p['tempo_morto_ms']} ms")
    L.append(f"   envelope (RMS {p['janela_envelope_ms']:g} ms): fundo {_n(e['ruido_fundo'])} ({_n(e['ruido_fundo_dbfs'], '{} dBFS')}), pico {e['pico']} ({_n(e['pico_dbfs'], '{} dBFS')})")
    a = rel["apito"]
    if a:
        L.append(f"   apito: {a['inicio_s']} s (por {a['por']}), Goertzel em {p['frequencia_apito']} Hz: fração {a['fracao_tom']}, "
                 f"frequência medida {_n(a['frequencia_medida_hz'], '{} Hz')}, tom por {a['duracao_tom_s']} s, pico {_n(a['pico_dbfs'], '{} dBFS')}")
    else:
        L.append("   apito: não ouvido (tempos contados do início do arquivo)")
    L.append(f"   {'#':>3} {'ms':>7} {'limiar':>7} {'margem':>6} {'pico dBFS':>9} {'rel dB':>6} {'subida ms':>9} {'cauda ms':>8} {'sat':>4} {'tom':>5}")
    for k, m in enumerate(rel["disparos"], start=1):
        ms = m["ms"] if m["ms"] is not None else js_round(m["s"] * 1000)
        cauda = "cortada" if m["cauda_cortada"] else _n(m["cauda_ms"])
        L.append(f"   {k:>3} {ms:>7} {m['limiar']:>7} {_n(m['margem']):>6} {_n(m['pico_dbfs']):>9} {_n(m['nivel_rel_db']):>6} {m['subida_ms']:>9} {cauda:>8} {m['saturadas']:>4} {m['tom']:>5}")
    if rel["antes_do_apito"]:
        L.append(f"   {len(rel['antes_do_apito'])} disparo(s) antes do apito, fora da conta: " + " ".join(f"{m['s']} s" for m in rel["antes_do_apito"]))
    L.append(f"   splits: {' '.join(map(str, rel['splits_ms'])) or '-'}   menor split: {_n(rel['menor_split_ms'], '{} ms')}"
             f"   folga sobre o tempo morto: {_n(rel['folga_tempo_morto_ms'], '{} ms')}")
    ref = rel.get("referencia")
    if ref:
        L.append(f"   referência ({ref['fonte']}): {ref['casados']}/{len(ref['disparos_ms'])} casados a ±{ref['tolerancia_ms']} ms, "
                 f"diferenças {' '.join(f'{d:+d}' for d in ref['diferencas_ms']) or '-'}, perdidos {ref['perdidos_ms'] or '-'}, "
                 f"menor split real {_n(ref['menor_split_real_ms'], '{} ms')}")
    if rel["vizinhos"]:
        tipo = "fora da referência" if rel["vizinhos_por"] == "referencia" else f"suspeitos ({SUSPEITO_VIZINHO_DB:g} dB ou mais abaixo da mediana, sem gabarito)"
        L.append(f"   vizinhos {tipo}: " + ", ".join(f"{v['ms']} ms a {_n(v['nivel_rel_db'])} dB" for v in rel["vizinhos"]))
    return "\n".join(L)


# --- Principal -----------------------------------------------------------------------------------------------------------------------------------

def principal(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("arquivos", nargs="+", type=Path, help="áudios de tentativa (WAV, ou .ogg/.webm com ffmpeg) e documentos .json do app")
    ap.add_argument("--json", dest="documentos", action="append", type=Path, default=[], help="documento do app (nicska/1 ou backup), para casar pelo audio_sha256")
    ap.add_argument("--gabarito", type=Path, help="CSV arquivo;disparos_s com a referência de cada áudio")
    ap.add_argument("--saida-json", type=Path, help="grava o relatório completo em JSON")
    ap.add_argument("--sensibilidade", type=float, help=f"padrão: o da tentativa casada, senão {SENSIBILIDADE_PADRAO}")
    ap.add_argument("--tempo-morto-ms", type=int, help=f"padrão: o da tentativa casada, senão {TEMPO_MORTO_MS_PADRAO}")
    ap.add_argument("--frequencia-apito", type=float, default=FREQUENCIA_APITO_PADRAO)
    ap.add_argument("--tolerancia-ms", type=int, default=20, help="distância máxima para casar um disparo com a referência (padrão 20)")
    a = ap.parse_args(argv)

    documentos = list(a.documentos) + [p for p in a.arquivos if p.suffix.lower() == ".json"]
    audios = [p for p in a.arquivos if p.suffix.lower() != ".json"]
    tentativas: list[dict] = []
    for d in documentos:
        try:
            tentativas += tentativas_do_documento(d)
        except (ValueError, json.JSONDecodeError) as e:
            raise SystemExit(str(e))
    por_sha = {t["audio_sha256"]: t for t in tentativas if t.get("audio_sha256")}
    gabarito = ler_gabarito(a.gabarito) if a.gabarito else {}

    relatorios = []
    if not audios:
        for t in tentativas:
            ms = list(t.get("disparos_ms") or [])
            sp = splits(ms)
            relatorios.append({"arquivo": t.get("id", "?"), "so_documento": True, "tentativa": {"id": t.get("id"), "data": t.get("data")},
                               "disparos_ms": ms, "splits_ms": sp, "menor_split_ms": min(sp) if sp else None})
    for caminho in audios:
        rel = {"arquivo": str(caminho)}
        try:
            rel["sha256"] = hashlib.sha256(caminho.read_bytes()).hexdigest()
            x, taxa, canais = ler_audio(caminho)
        except (OSError, ValueError) as e:
            rel["erro"] = str(e)
            relatorios.append(rel)
            continue
        t = por_sha.get(rel["sha256"])
        det = (t or {}).get("detector") or {}
        sens = a.sensibilidade if a.sensibilidade is not None else det.get("sensibilidade", SENSIBILIDADE_PADRAO)
        morto = a.tempo_morto_ms if a.tempo_morto_ms is not None else det.get("tempo_morto_ms", TEMPO_MORTO_MS_PADRAO)
        if caminho.name in gabarito:
            ref, fonte = gabarito[caminho.name], "gabarito"
        elif t is not None:
            ref, fonte = list(t.get("disparos_ms") or []), "app"
        else:
            ref, fonte = None, None
        rel.update(analisar_audio(x, taxa, sens, morto, a.frequencia_apito, ref, fonte, a.tolerancia_ms))
        rel["canais_originais"] = canais
        if t is not None:
            rel["tentativa"] = {"id": t.get("id"), "data": t.get("data"), "inicio": t.get("inicio"), "editada": t.get("editada")}
        relatorios.append(rel)

    print("\n\n".join(texto(r) for r in relatorios))
    if a.saida_json:
        a.saida_json.write_text(json.dumps({"ferramenta": "analisar-tentativas", "tentativas": relatorios}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return 1 if any("erro" in r for r in relatorios) else 0


if __name__ == "__main__":
    sys.exit(principal())
