#!/usr/bin/env python3
"""Gera a landing page estática em site/ (pt em /, en em /en/, es em /es/, mais /privacidade/).

Uso: python3 tools/gerar-site.py
Os links das lojas ficam em LOJAS: com None o botão aparece como "Em breve"; ao publicar, troque pela URL.
O GitHub Pages publica a pasta site/ (workflow .github/workflows/site.yml); o domínio vem de site/CNAME.
"""
import html
from pathlib import Path
from typing import NamedTuple

from site_conteudo import CSS, T
from site_markdown import md_para_html

RAIZ = Path(__file__).resolve().parent.parent
SITE = RAIZ / "site"
DOMINIO = "nicska.driit.co"
REPO = "https://github.com/HyakoV3/nicska"
SPONSORS = "https://github.com/sponsors/HyakoV3"
LOJAS = {"play": None, "appstore": None}  # troque None pela URL quando a loja publicar


class Cabecalho(NamedTuple):
    """O que muda no <head> de cada página."""

    lang: str
    titulo: str
    desc: str
    caminho: str


def head(cab):
    url = f"https://{DOMINIO}{cab.caminho}"
    alt = "".join(f'<link rel="alternate" hreflang="{h}" href="https://{DOMINIO}{c}">' for h, c in (("pt", "/"), ("en", "/en/"), ("es", "/es/")))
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


def pagina(idioma):
    t = T[idioma]
    base = t["base"]
    recs = "".join(f'<div class="card"><h3>{html.escape(a)}</h3><p>{html.escape(b)}</p></div>' for a, b in t["rec"])
    outros = " · ".join(
        f'<a href="{c}">{n}</a>' for n, c in (("Português", "/"), ("English", "/en/"), ("Español", "/es/")) if c != base
    )
    return head(Cabecalho(t["lang"], t["titulo"], t["desc"], base)) + f"""<body>
<div class="wrap">
<div class="top"><span>{outros}</span></div>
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
<section aria-labelledby="priv"><h2 id="priv">{t['h_priv']}</h2><p>{html.escape(t['priv'])} <a href="/privacidade/">{t['priv_link']}</a>.</p></section>
<section aria-labelledby="apoio"><h2 id="apoio">{t['h_apoio']}</h2><p>{html.escape(t['apoio'])}</p><p><a class="btn" href="{SPONSORS}" rel="noopener">{t['apoio_btn']}</a></p></section>
<section><p class="aviso">{html.escape(t['aviso'])}</p></section>
</main>
<footer><span>© Nicska · {t['foot']}</span><span><a href="/privacidade/">{t['priv_t']}</a> · <a href="{REPO}">GitHub</a> · <a href="{SPONSORS}" rel="noopener">Sponsors</a></span></footer>
</div>
</body>
</html>
"""


def privacidade():
    t = T["pt"]
    corpo = md_para_html((RAIZ / "docs" / "privacidade.md").read_text(encoding="utf-8"))
    cabecalho = Cabecalho(t["lang"], "Política de privacidade · Nicska", "Política de privacidade do Nicska: o app não acessa a internet e seus dados ficam no aparelho.", "/privacidade/")
    return head(cabecalho) + f"""<body>
<div class="wrap"><div class="top"><a href="/">← Nicska</a></div>
<main class="doc">{corpo}</main>
<footer><span>© Nicska · MIT</span><span><a href="{REPO}">GitHub</a></span></footer></div>
</body>
</html>
"""


def main():
    for pasta in ("en", "es", "privacidade"):
        (SITE / pasta).mkdir(parents=True, exist_ok=True)
    (SITE / "style.css").write_text(CSS.strip() + "\n", encoding="utf-8")
    (SITE / "index.html").write_text(pagina("pt"), encoding="utf-8")
    (SITE / "en" / "index.html").write_text(pagina("en"), encoding="utf-8")
    (SITE / "es" / "index.html").write_text(pagina("es"), encoding="utf-8")
    (SITE / "privacidade" / "index.html").write_text(privacidade(), encoding="utf-8")
    (SITE / "CNAME").write_text(DOMINIO + "\n", encoding="utf-8")
    (SITE / ".nojekyll").write_text("", encoding="utf-8")
    (SITE / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: https://{DOMINIO}/sitemap.xml\n", encoding="utf-8")
    urls = "".join(f"<url><loc>https://{DOMINIO}{c}</loc></url>" for c in ("/", "/en/", "/es/", "/privacidade/"))
    (SITE / "sitemap.xml").write_text(f'<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">{urls}</urlset>\n', encoding="utf-8")
    print("site/ gerado")


if __name__ == "__main__":
    main()
