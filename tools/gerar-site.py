#!/usr/bin/env python3
"""Gera a landing page estática em site/ (pt em /, en em /en/, es em /es/, e a política de privacidade em cada idioma).
Uso: python3 tools/gerar-site.py
Os links das lojas ficam em LOJAS: com None o botão aparece como "Em breve"; ao publicar, troque pela URL.
A pasta site/ é servida em nicska.app pelo nginx de deploy/site/ (o CI confere que a imagem sobe).
"""
import html
from pathlib import Path
from typing import NamedTuple

from site_conteudo import CSS, T
from site_markdown import md_para_html

RAIZ = Path(__file__).resolve().parent.parent
SITE = RAIZ / "site"
DOMINIO = "nicska.app"
EMAIL = "contato@nicska.app"
NOMES = {"pt": "Português", "en": "English", "es": "Español"}
TELAS = ("cronometro", "tentativas", "splits", "evolucao")
REPO = "https://github.com/HyakoV3/nicska"
SPONSORS = "https://github.com/sponsors/HyakoV3"
LOJAS = {"play": None, "appstore": None}  # troque None pela URL quando a loja publicar


class Cabecalho(NamedTuple):
    """O que muda no <head> de cada página."""

    lang: str
    titulo: str
    desc: str
    caminho: str
    chave: str  # "base" ou "caminho_priv": de qual página vêm os endereços nos outros idiomas


def head(cab):
    url = f"https://{DOMINIO}{cab.caminho}"
    alt = "".join(f'<link rel="alternate" hreflang="{h}" href="https://{DOMINIO}{c}">' for h, c in ((h, t[cab.chave]) for h, t in T.items()))
    return f"""<!doctype html>
<html lang="{cab.lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(cab.titulo)}</title>
<meta name="description" content="{html.escape(cab.desc)}">
<link rel="canonical" href="{url}">{alt}
<link rel="icon" href="/img/favicon.png" type="image/png">
<meta property="og:type" content="website"><meta property="og:title" content="{html.escape(cab.titulo)}"><meta property="og:description" content="{html.escape(cab.desc)}">
<meta property="og:image" content="https://{DOMINIO}/img/icone.png"><meta property="og:url" content="{url}">
<meta name="theme-color" content="#14181F">
<link rel="stylesheet" href="/style.css">
</head>
"""


def botao_loja(t, loja):
    """O botão de uma loja (play, appstore): link se ela já publicou, "Em breve" se não."""
    rotulo, url = t[loja], LOJAS[loja]
    if url:
        return f'<a class="btn" href="{url}" rel="noopener">{rotulo}</a>'
    return f'<span class="btn" aria-disabled="true" role="link"><small>{t["soon"]}</small>{rotulo}</span>'


def outros_idiomas(idioma, chave):
    return " · ".join(f'<a href="{T[i][chave]}">{n}</a>' for i, n in NOMES.items() if i != idioma)


def telas(t):
    itens = "".join(
        f'<li><img src="/img/telas/{nome}.webp" alt="{html.escape(legenda)}" width="720" height="1280" loading="lazy"><span>{html.escape(legenda)}</span></li>'
        for nome, legenda in zip(TELAS, t["telas"])
    )
    return f'<section aria-labelledby="telas"><h2 id="telas">{t["h_telas"]}</h2><ul class="telas">{itens}</ul></section>'


def rodape(t, texto):
    return f'<footer><span>© Nicska · {texto}</span><span><a href="{t["caminho_priv"]}">{t["priv_t"]}</a> · <a href="mailto:{EMAIL}">{EMAIL}</a> · <a href="{REPO}">GitHub</a> · <a href="{SPONSORS}" rel="noopener">Sponsors</a></span></footer>'


def pagina(idioma):
    t = T[idioma]
    base = t["base"]
    recs = "".join(f'<div class="card"><h3>{html.escape(a)}</h3><p>{html.escape(b)}</p></div>' for a, b in t["rec"])
    return head(Cabecalho(t["lang"], t["titulo"], t["desc"], base, "base")) + f"""<body>
<div class="wrap">
<div class="top"><span>{outros_idiomas(idioma, "base")}</span></div>
<main>
<div class="hero">
<div>
<h1>{t['h1']}</h1>
<p class="pron">{t['pron']}</p>
<p class="tag">{html.escape(t['tag'])}</p>
<p class="sub">{html.escape(t['sub'])}</p>
<div class="btns">
{botao_loja(t, 'play')}
{botao_loja(t, 'appstore')}
<a class="btn primario" href="{REPO}/releases/latest"><small>Android 7+</small>{t['apk']}</a>
<a class="btn" href="{REPO}"><small>MIT</small>{t['gh']}</a>
</div>
</div>
<img src="/img/icone.png" alt="Nicska" width="512" height="512">
</div>
<section aria-labelledby="rec"><h2 id="rec">{t['h_rec']}</h2><div class="grade">{recs}</div></section>
{telas(t)}
<section aria-labelledby="priv"><h2 id="priv">{t['h_priv']}</h2><p>{html.escape(t['priv'])} <a href="{t['caminho_priv']}">{t['priv_link']}</a>.</p></section>
<section aria-labelledby="apoio"><h2 id="apoio">{t['h_apoio']}</h2><p>{html.escape(t['apoio'])}</p><p><a class="btn" href="{SPONSORS}" rel="noopener">{t['apoio_btn']}</a></p></section>
<section><p class="aviso">{html.escape(t['aviso'])}</p></section>
</main>
{rodape(t, t['foot'])}
</div>
</body>
</html>
"""


def privacidade(idioma):
    t = T[idioma]
    sufixo = "" if idioma == "pt" else f".{idioma}"
    texto = (RAIZ / "docs" / f"privacidade{sufixo}.md").read_text(encoding="utf-8")
    cabecalho = Cabecalho(t["lang"], f"{t['priv_t']} · Nicska", t["priv_desc"], t["caminho_priv"], "caminho_priv")
    return head(cabecalho) + f"""<body>
<div class="wrap"><div class="top"><a href="{t['base']}">← Nicska</a>&emsp;<span>{outros_idiomas(idioma, "caminho_priv")}</span></div>
<main class="doc">{md_para_html(texto)}</main>
{rodape(t, t['foot'])}</div>
</body>
</html>
"""


def escrever(caminho, texto):
    """Grava a página de um endereço ("/en/privacy/" vira site/en/privacy/index.html)."""
    pasta = SITE / caminho.strip("/")
    pasta.mkdir(parents=True, exist_ok=True)
    (pasta / "index.html").write_text(texto, encoding="utf-8")


def main():
    for idioma, t in T.items():
        escrever(t["base"], pagina(idioma))
        escrever(t["caminho_priv"], privacidade(idioma))
    (SITE / "style.css").write_text(CSS.strip() + "\n", encoding="utf-8")
    (SITE / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: https://{DOMINIO}/sitemap.xml\n", encoding="utf-8")
    urls = "".join(f"<url><loc>https://{DOMINIO}{t[chave]}</loc></url>" for chave in ("base", "caminho_priv") for t in T.values())
    (SITE / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>\n', encoding="utf-8")
    print("site/ gerado")


if __name__ == "__main__":
    main()
