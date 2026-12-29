"""Testes de caracterização do tools/gerar-site.py: o site gerado é byte a byte o que está em site/."""

import unittest
from pathlib import Path
from unittest import mock

from apoio_testes import AQUI, carregar, pasta_temporaria, rodar_main

gs = carregar("gerar-site.py")

GERADOS = ["style.css", "index.html", "en/index.html", "es/index.html", "privacidade/index.html", "en/privacy/index.html",
           "es/privacidad/index.html", "robots.txt", "sitemap.xml"]


class TesteGerarSite(unittest.TestCase):
    def test_gera_o_site_igual_ao_versionado(self):
        pasta = pasta_temporaria(self)
        with mock.patch.object(gs, "SITE", pasta):
            self.assertEqual(rodar_main(gs), ("site/ gerado\n", None))
        self.assertEqual(sorted(str(p.relative_to(pasta)) for p in pasta.rglob("*") if p.is_file()), sorted(GERADOS))
        gerados = {nome: (pasta / nome).read_bytes() for nome in GERADOS}
        self.assertEqual(gerados, {nome: (AQUI.parent / "site" / nome).read_bytes() for nome in GERADOS})

    def test_botao_da_loja_publicada(self):
        with mock.patch.dict(gs.LOJAS, {"play": "https://play.example/x"}):
            pagina = gs.pagina("en")
        self.assertIn('<a class="btn" href="https://play.example/x" rel="noopener">Google Play</a>\n', pagina)
        self.assertIn('<span class="btn" aria-disabled="true" role="link"><small>Coming soon</small>App Store</span>\n', pagina)

    def test_markdown(self):
        md = ("# Título *com* `código`\n\n## Seção\n- item **forte**\n- [link](https://a.b/c)\n"
              "texto <https://x.y> <a@b.co> & <b>\n---\n   \n- fim")
        self.assertEqual(gs.md_para_html(md), "\n".join([
            "<h1>Título com <code>código</code></h1>",
            "<h2>Seção</h2>",
            "<ul>",
            "<li>item <strong>forte</strong></li>",
            '<li><a href="https://a.b/c" rel="noopener">link</a></li>',
            "</ul>",
            '<p>texto <a href="https://x.y" rel="noopener">https://x.y</a> <a href="mailto:a@b.co">a@b.co</a> &amp; &lt;b&gt;</p>',
            "<hr>",
            "<ul>",
            "<li>fim</li>",
            "</ul>",
        ]))
        self.assertEqual(gs.md_para_html(""), "")


if __name__ == "__main__":
    unittest.main()
