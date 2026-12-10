#!/usr/bin/env python3
"""A tabela e o resumo em texto do comparar-com-timer."""
from comparar_timer_criterios import Criterios


def descricao_das_difs(x: dict) -> str:
    """'ok '/'!! ' (dentro ou fora da tolerância) e as diferenças; '?? ' e o que faltou ou sobrou se a contagem não bate."""
    if not x["mesma_contagem"]:
        return f"?? contagem diferente (faltou {max(0, len(x['timer']) - len(x['app']))}, sobrou {max(0, len(x['app']) - len(x['timer']))})"
    return ("ok " if x["dentro"] else "!! ") + " ".join(f"{d:+d}" for d in x["difs"])


def linha_da_tabela(x: dict) -> str:
    if "erro" in x:
        return f"{x['n']:>3} {x['grupo']:<10} {x['erro']}"
    return f"{x['n']:>3} {x['grupo']:<10} {len(x['timer']):>5} {len(x['app']):>5}  {descricao_das_difs(x)}"


def imprimir_tabela(res: list[dict]) -> None:
    print(f"{'n':>3} {'grupo':<10} {'timer':>5} {'app':>5}  diferenças por disparo (ms, app − timer)")
    for x in res:
        print(linha_da_tabela(x))


def imprimir_grupos(grupos: dict[str, float]) -> None:
    if len(grupos) <= 1:
        return
    print("1º disparo, diferença média (app − timer) por grupo:")
    for g, v in grupos.items():
        print(f"  {g:<12} {v:+.1f} ms")
    print(f"  entre grupos: {max(grupos.values()) - min(grupos.values()):.1f} ms (meta da latência anulada: até ~10 ms)")


def imprimir_resumo(r: dict, criterios: Criterios) -> None:
    print()
    print(f"Contagem igual: {r['contagem_igual']}/{r['tentativas']} ({r['contagem_pct']:.1f}%), meta {criterios.meta_contagem:g}%: {'PASSA' if r['passa_contagem'] else 'NÃO PASSA'}")
    if r["maior_dif_ms"] is not None:
        print(f"Tempo: {r['dentro_da_tolerancia']}/{r['disparos_comparados']} disparos dentro de ±{criterios.tolerancia_ms} ms, maior diferença {r['maior_dif_ms']} ms: {'PASSA' if r['passa_tempo'] else 'NÃO PASSA'}")
    imprimir_grupos(r["primeiro_por_grupo_ms"])
