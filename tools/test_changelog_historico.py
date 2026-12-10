"""Testes do tools/changelog_historico.py: quais versões faltam e como a seção de cada uma é montada (sem rodar o tzt nem tocar no CHANGELOG do repositório)."""

import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import changelog_historico as h  # noqa: E402
import historico_tezcat as ht  # noqa: E402

TAGS = "v0.1.0\nv0.1.1\nv0.1.1-rc2\nv0.1.2\nv0.2.0-rc1\nnada\nv0.10.0\n"


def v(numero="0.1.2", anterior="v0.1.1"):
    return h.Versao(numero, f"v{numero}", "2026-11-24", anterior)


class TesteVersoes(unittest.TestCase):
    def test_numeros_com_tag_ordena_como_numero_e_junta_rc_e_final(self):
        with mock.patch.object(h.mudancas, "git", return_value=TAGS):
            self.assertEqual(h.numeros_com_tag(), ["0.1.0", "0.1.1", "0.1.2", "0.2.0", "0.10.0"])

    def test_so_entram_as_versoes_que_faltam_da_mais_nova_para_a_mais_antiga(self):
        saidas = {("log", "-1", "--format=%as"): "2026-11-24\n"}
        with (
            mock.patch.object(h, "numeros_com_tag", return_value=["0.1.0", "0.1.1", "0.1.2"]),
            mock.patch.object(h, "numeros_do_changelog", return_value={"0.1.2"}),
            mock.patch.object(h.mudancas, "ultima_tag", side_effect=lambda n: f"v{n}"),
            mock.patch.object(h.mudancas, "git", side_effect=lambda *a: saidas[a[:3]]),
        ):
            achadas = h.versoes_a_preencher()
        self.assertEqual([x.numero for x in achadas], ["0.1.1", "0.1.0"])
        self.assertEqual([x.anterior for x in achadas], ["v0.1.0", None])

    def test_changelog_sem_arquivo_nao_tem_versoes(self):
        with tempfile.TemporaryDirectory() as t, mock.patch.object(h.mudancas, "RAIZ", Path(t)):
            self.assertEqual(h.numeros_do_changelog(), set())


class TesteSecao(unittest.TestCase):
    def test_a_primeira_versao_nao_tem_de_onde_contar(self):
        self.assertIn("primeira versão pública", h.lista_de(v("0.1.0", None)))

    def test_lista_vem_dos_commits_entre_as_tags(self):
        with mock.patch.object(h.mudancas, "assuntos_entre", return_value=["feat: algo (#1)", "fix: outro (#2)"]) as c:
            texto = h.lista_de(v())
        c.assert_called_once_with("v0.1.1", "v0.1.2")
        self.assertIn("#### Novidades\n\n* algo (#1)", texto)
        self.assertIn("#### Correções\n\n* outro (#2)", texto)

    def test_secao_junta_titulo_lista_e_bloco(self):
        with mock.patch.object(h.mudancas, "assuntos_entre", return_value=["fix: x (#1)"]):
            texto = h.secao(v(), "<!-- tezcat: x -->\n\n### 🔬 Code Quality\n")
        self.assertTrue(texto.startswith("## [0.1.2] (2026-11-24)\n\n### Mudanças"))
        self.assertLess(texto.index("### Mudanças"), texto.index("<!-- tezcat"))

    def test_sem_bloco_a_versao_entra_so_com_a_lista(self):
        with mock.patch.object(h.mudancas, "assuntos_entre", return_value=["fix: x (#1)"]):
            self.assertNotIn("tezcat", h.secao(v(), None))

    def test_comando_do_tezcat_usa_a_versao_e_a_anterior(self):
        c = ht.comando_do_tezcat(v())
        self.assertEqual(c[c.index("--version") + 1], "0.1.2")
        self.assertEqual(c[c.index("--prev-version") + 1], "0.1.1")
        self.assertEqual(ht.comando_do_tezcat(v("0.1.0", None))[-3], "0.1.0")


class TesteGravacao(unittest.TestCase):
    def test_acrescentar_poe_a_versao_antiga_abaixo_das_novas(self):
        with tempfile.TemporaryDirectory() as t, mock.patch.object(h.mudancas, "RAIZ", Path(t)):
            (Path(t) / "CHANGELOG.md").write_text("# Changelog\n\n## [0.1.8] (d)\n\ntexto\n", encoding="utf-8")
            h.acrescentar("## [0.1.7] (d)\n\nvelha\n")
            texto = (Path(t) / "CHANGELOG.md").read_text(encoding="utf-8")
        self.assertLess(texto.index("[0.1.8]"), texto.index("[0.1.7]"))
        self.assertEqual(texto.count("## ["), 2)

    def test_sem_aplicar_nao_roda_o_tzt_nem_grava(self):
        with (
            mock.patch.object(h, "versoes_a_preencher", return_value=[v()]),
            mock.patch.object(h.mudancas, "assuntos_entre", return_value=[]),
            mock.patch.object(h, "bloco_do_tezcat") as tzt,
            mock.patch.object(h, "acrescentar") as grava,
        ):
            self.assertEqual(h.preencher(False), 1)
        tzt.assert_not_called()
        grava.assert_not_called()

    def test_com_aplicar_grava_uma_secao_por_versao(self):
        with (
            mock.patch.object(h, "versoes_a_preencher", return_value=[v(), v("0.1.1", None)]),
            mock.patch.object(h.mudancas, "assuntos_entre", return_value=[]),
            mock.patch.object(h, "bloco_do_tezcat", return_value="<!-- tezcat: a -->\n"),
            mock.patch.object(h, "acrescentar") as grava,
        ):
            self.assertEqual(h.preencher(True), 2)
        self.assertEqual(grava.call_count, 2)

    def test_argumento_desconhecido_para_com_uso(self):
        with mock.patch.object(sys, "argv", ["x", "--outra"]), self.assertRaises(SystemExit):
            h.main()


if __name__ == "__main__":
    unittest.main()
