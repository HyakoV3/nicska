"""O relatório em texto de tools/analisar-tentativas.py: um bloco por arquivo (erro, só documento ou a análise completa)."""
from __future__ import annotations

from tentativas_medidas import SUSPEITO_VIZINHO_DB, ms_do_disparo


def _n(v, fmt: str = "{}") -> str:
    return "-" if v is None else fmt.format(v)


def _lista(valores: list) -> str:
    return " ".join(map(str, valores)) or "-"


def _so_documento(rel: dict) -> list[str]:
    return [f"   tentativa {rel['tentativa']['id']} (sem áudio: só o que o app guardou)",
            f"   disparos: {len(rel['disparos_ms'])}   menor split: {_n(rel['menor_split_ms'], '{} ms')}   splits: {_lista(rel['splits_ms'])}"]


def _cabecalho(rel: dict) -> list[str]:
    p, e = rel["parametros"], rel["envelope"]
    tentativa = f", tentativa {rel['tentativa']['id']}" if rel.get("tentativa") else ""
    return [
        f"   {rel['taxa']} Hz, {rel['duracao_s']} s, sha256 {rel['sha256'][:12]}…" + tentativa,
        f"   detector: sensibilidade {p['sensibilidade']} (piso {p['piso']}), subida {p['subida']}× a cauda (τ {p['tau_cauda_s'] * 1000:g} ms), "
        f"tempo morto {p['tempo_morto_ms']} ms",
        f"   envelope (RMS {p['janela_envelope_ms']:g} ms): fundo {_n(e['ruido_fundo'])} ({_n(e['ruido_fundo_dbfs'], '{} dBFS')}), "
        f"pico {e['pico']} ({_n(e['pico_dbfs'], '{} dBFS')})",
    ]


def _apito(rel: dict) -> list[str]:
    a = rel["apito"]
    if not a:
        return ["   apito: não ouvido (tempos contados do início do arquivo)"]
    return [f"   apito: {a['inicio_s']} s (por {a['por']}), Goertzel em {rel['parametros']['frequencia_apito']} Hz: fração {a['fracao_tom']}, "
            f"frequência medida {_n(a['frequencia_medida_hz'], '{} Hz')}, tom por {a['duracao_tom_s']} s, pico {_n(a['pico_dbfs'], '{} dBFS')}"]


def _linha_do_disparo(k: int, m: dict) -> str:
    cauda = "cortada" if m["cauda_cortada"] else _n(m["cauda_ms"])
    return (f"   {k:>3} {ms_do_disparo(m):>7} {m['limiar']:>7} {_n(m['margem']):>6} {_n(m['pico_dbfs']):>9} {_n(m['nivel_rel_db']):>6} "
            f"{m['subida_ms']:>9} {cauda:>8} {m['saturadas']:>4} {m['tom']:>5}")


def _tabela(rel: dict) -> list[str]:
    cabeca = f"   {'#':>3} {'ms':>7} {'limiar':>7} {'margem':>6} {'pico dBFS':>9} {'rel dB':>6} {'subida ms':>9} {'cauda ms':>8} {'sat':>4} {'tom':>5}"
    return [cabeca] + [_linha_do_disparo(k, m) for k, m in enumerate(rel["disparos"], start=1)]


def _tempos(rel: dict) -> list[str]:
    antes = rel["antes_do_apito"]
    linhas = [f"   {len(antes)} disparo(s) antes do apito, fora da conta: " + " ".join(f"{m['s']} s" for m in antes)] if antes else []
    return linhas + [f"   splits: {_lista(rel['splits_ms'])}   menor split: {_n(rel['menor_split_ms'], '{} ms')}"
                     f"   folga sobre o tempo morto: {_n(rel['folga_tempo_morto_ms'], '{} ms')}"]


def _referencia(rel: dict) -> list[str]:
    ref = rel.get("referencia")
    if not ref:
        return []
    return [f"   referência ({ref['fonte']}): {ref['casados']}/{len(ref['disparos_ms'])} casados a ±{ref['tolerancia_ms']} ms, "
            f"diferenças {' '.join(f'{d:+d}' for d in ref['diferencas_ms']) or '-'}, perdidos {ref['perdidos_ms'] or '-'}, "
            f"menor split real {_n(ref['menor_split_real_ms'], '{} ms')}"]


def _vizinhos(rel: dict) -> list[str]:
    if not rel["vizinhos"]:
        return []
    tipo = "fora da referência" if rel["vizinhos_por"] == "referencia" else f"suspeitos ({SUSPEITO_VIZINHO_DB:g} dB ou mais abaixo da mediana, sem gabarito)"
    return [f"   vizinhos {tipo}: " + ", ".join(f"{v['ms']} ms a {_n(v['nivel_rel_db'])} dB" for v in rel["vizinhos"])]


def texto(rel: dict) -> str:
    linhas = [f"== {rel['arquivo']}"]
    if "erro" in rel:
        return "\n".join(linhas + [f"   erro: {rel['erro']}"])
    if rel.get("so_documento"):
        return "\n".join(linhas + _so_documento(rel))
    for secao in (_cabecalho, _apito, _tabela, _tempos, _referencia, _vizinhos):
        linhas += secao(rel)
    return "\n".join(linhas)
