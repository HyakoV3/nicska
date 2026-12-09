"""Testes de caracterização do tools/contraste.py: a saída (texto e Markdown) e o código de saída."""

import re
import sys
import unittest
from unittest import mock

from apoio_testes import AQUI, carregar, rodar_main

contraste = carregar("contraste.py")

TOKENS = sorted({fg for fg, _, _, _ in contraste.PARES} | {bg for _, bg, _, _ in contraste.PARES})
FUNDOS = {bg for _, bg, _, _ in contraste.PARES}
# acento-botao e tempo-fundo são as duas coisas: ficam na cor do texto, e o que vai sobre eles fica na cor do fundo.
DUPLOS = FUNDOS & {fg for fg, _, _, _ in contraste.PARES}
NA_COR_DO_FUNDO = (FUNDOS - DUPLOS) | {fg for fg, bg, _, _ in contraste.PARES if bg in DUPLOS}


def bloco(seletor, cores=("#000000", "#ffffff")):
    """Um bloco CSS com todos os tokens: os de primeiro plano na primeira cor, os de fundo na segunda."""
    linhas = [f"  --{t}: {cores[t in NA_COR_DO_FUNDO]};" for t in TOKENS]
    return seletor + " {\n" + "\n".join(linhas) + "\n}\n"


def sem_token(css, token):
    return re.sub(rf"  --{token}: [^;]*;\n", "", css)


def rodar(css, *args):
    """(saída, código de saída) do main() com o CSS dado."""
    tema = mock.Mock(read_text=mock.Mock(return_value=css))
    with mock.patch.object(contraste, "CSS", tema), mock.patch.object(sys, "argv", ["contraste.py", *args]):
        return rodar_main(contraste)


CSS_OK = (
    bloco(":root")
    + bloco(':root[data-tema="escuro"]', ("#ffffff", "#000000"))
    + "/* comentário { com chaves } */\n"
    + bloco(':root[data-estilo="titanio"]', ("#111111", "#eeeeee"))
    + '@media (min-width: 1px) {\n' + bloco(':root[data-estilo="titanio"][data-tema="escuro"]', ("#eeeeee", "#111111")) + "}\n"
    + bloco(':root[data-tema="alto-contraste"]')
)


class TesteContraste(unittest.TestCase):
    def test_markdown_do_tema_real_e_a_tabela_do_design_tokens(self):
        saida, codigo = rodar(contraste.CSS.read_text(encoding="utf-8"), "--markdown")
        self.assertEqual(codigo, 0)
        doc = (AQUI.parent / "docs" / "design-tokens.md").read_text(encoding="utf-8")
        self.assertIn(saida.strip(), doc)

    def test_texto_do_tema_real_passa(self):
        saida, codigo = rodar(contraste.CSS.read_text(encoding="utf-8"))
        self.assertEqual(codigo, 0)
        self.assertTrue(saida.endswith("\nTudo dentro da meta.\n"))

    def test_tudo_ok_texto(self):
        saida, codigo = rodar(CSS_OK)
        self.assertEqual(codigo, 0)
        self.assertIn("\n== Estilo normal ==\n", saida)
        self.assertIn("\n== Estilo titanio ==\n", saida)
        self.assertIn("texto / fundo                    (meta 4.5:1)  claro: 21.00:1 ok  escuro: 21.00:1 ok\n", saida)
        self.assertIn("\n== Modo alto contraste (metas AAA) ==\n", saida)
        self.assertIn("foco / superficie                (meta 4.5:1)  21.00:1 ok\n", saida)

    def test_tudo_ok_markdown(self):
        saida, codigo = rodar(CSS_OK, "--markdown")
        self.assertEqual(codigo, 0)
        self.assertTrue(saida.startswith("\n#### Estilo `normal`\n\n| Par (texto / fundo) | Uso | Meta | Claro | Escuro |\n|---|---|---|---|---|\n"))
        self.assertIn("| `texto` / `fundo` | Texto principal sobre o fundo | 4.5:1 | 21.00:1 ✓ | 21.00:1 ✓ |\n", saida)
        self.assertIn("| `foco` / `fundo` | Anel de foco sobre o fundo | 4.5:1 | 21.00:1 ✓ |\n", saida)
        self.assertNotIn("Tudo dentro", saida)

    def test_sem_estilo_normal(self):
        saida, codigo = rodar(bloco(':root[data-estilo="x"]'))
        self.assertEqual((saida, codigo), ("ERRO: falta o estilo normal (o :root padrão).\n", 1))

    def test_contraste_baixo_e_falta_de_token_e_de_bloco(self):
        css = (
            bloco(":root", ("#777777", "#888888"))
            + sem_token(bloco(':root[data-tema="escuro"]'), "foco")
            + bloco(':root[data-tema="escuro"]')
            + sem_token(bloco(':root[data-tema="alto-contraste"]', ("#777777", "#ffffff")), "info")
        )
        saida, codigo = rodar(css)
        self.assertEqual(codigo, 1)
        self.assertIn('ERRO (normal): o escuro precisa de exatamente um bloco [data-tema="escuro"] (achei 2).\n', saida)
        self.assertIn("foco / fundo                     (meta 3.0:1)  claro:  1.26:1 FALHA  escuro: sem token\n", saida)
        self.assertIn("ERRO (alto-contraste): falta o token info.\n", saida)
        self.assertIn("texto / fundo                    (meta 7.0:1)   4.48:1 FALHA\n", saida)
        self.assertTrue(saida.endswith("\n71 problema(s) encontrado(s).\n"))
        md, codigo_md = rodar(css, "--markdown")
        self.assertEqual(codigo_md, 1)
        self.assertIn("| `foco` / `fundo` | Anel de foco sobre o fundo | 3.0:1 | 1.26:1 ✗ | — |\n", md)
        self.assertIn("| `texto` / `fundo` | Texto principal sobre o fundo | 7.0:1 | 4.48:1 ✗ |\n", md)

    def test_sem_bloco_claro_nem_escuro_nem_alto_contraste(self):
        css = bloco(":root") + bloco(':root[data-estilo="y"][data-tema="escuro"]') + bloco(':root[data-estilo="z"]')
        saida, codigo = rodar(css)
        self.assertEqual(codigo, 1)
        self.assertIn('ERRO (normal): o escuro precisa de exatamente um bloco [data-tema="escuro"] (achei 0).\n', saida)
        self.assertIn("ERRO (y): falta o bloco claro.\n", saida)
        self.assertIn('ERRO (z): o escuro precisa de exatamente um bloco [data-tema="escuro"] (achei 0).\n', saida)
        self.assertIn('ERRO: falta o bloco :root[data-tema="alto-contraste"].\n', saida)
        self.assertTrue(saida.endswith("\n38 problema(s) encontrado(s).\n"))

    def test_o_escuro_do_estilo_herda_o_claro_do_estilo(self):
        estilos, alto = contraste.ler_tokens(CSS_OK)
        self.assertEqual(sorted(estilos), ["normal", "titanio"])
        self.assertEqual(len(estilos["titanio"]["escuro"]), 1)
        self.assertEqual(alto["texto"], "#000000")


if __name__ == "__main__":
    unittest.main()
