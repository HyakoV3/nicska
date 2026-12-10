"""Testes do tools/bump.py: o que a troca de versão pode e não pode tocar."""

import re
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import bump  # noqa: E402
import bump_tezcat  # noqa: E402

LOCK_REAL = (
    '{\n  "name": "nicska",\n  "version": "0.3.9",\n  "lockfileVersion": 3,\n  "packages": {\n'
    '    "": {\n      "name": "nicska",\n      "version": "0.3.9",\n      "license": "MIT"\n    },\n'
    '    "node_modules/x": {\n      "version": "0.3.9",\n      "resolved": "https://registro/x.tgz"\n    }\n  }\n}\n'
)


class TesteTroca(unittest.TestCase):
    def regra(self, arquivo: str) -> bump.Regra:
        return next(r for r in bump.regras("0.3.9") if r.arquivo == arquivo)

    def troca(self, arquivo: str, antes: str) -> str:
        """Troca 0.3.9 por 0.3.10 em `antes` pela regra do `arquivo`."""
        return bump.trocar(antes, (self.regra(arquivo), "0.3.10"))

    def test_cargo_lock_so_troca_a_estrofe_do_app(self):
        lock = 'name = "serde"\nversion = "0.3.9"\n\nname = "nicska"\nversion = "0.3.9"\n'
        self.assertEqual(self.troca("src-tauri/Cargo.lock", lock), 'name = "serde"\nversion = "0.3.9"\n\nname = "nicska"\nversion = "0.3.10"\n')

    def test_package_lock_real_troca_so_a_raiz_e_o_pacote_vazio(self):
        """Uma dependência com a mesma versão do app, numa linha própria (como no lockfile de verdade), não conta nem derruba o bump."""
        novo = bump.trocar(LOCK_REAL, (self.regra("package-lock.json"), "0.3.10"))
        self.assertEqual(len(re.findall(r'"version": "0\.3\.10"', novo)), 2)
        self.assertIn('"node_modules/x": {\n      "version": "0.3.9"', novo)

    def test_cargo_toml_so_troca_a_tabela_package(self):
        toml = '[package]\nname = "nicska"\nversion = "0.3.9"\n\n[dependencies.foo]\nversion = "0.3.9"\n'
        self.assertEqual(self.troca("src-tauri/Cargo.toml", toml), '[package]\nname = "nicska"\nversion = "0.3.10"\n\n[dependencies.foo]\nversion = "0.3.9"\n')

    def test_mantem_as_quebras_de_linha_crlf(self):
        lock = 'name = "nicska"\r\nversion = "0.3.9"\r\n'
        self.assertEqual(self.troca("src-tauri/Cargo.lock", lock), 'name = "nicska"\r\nversion = "0.3.10"\r\n')

    def test_recusa_quando_o_arquivo_mudou_de_forma(self):
        with self.assertRaises(SystemExit):
            bump.trocar("sem versão aqui", (self.regra("package.json"), "0.3.10"))

    def test_readme_troca_so_o_estado(self):
        texto = "**Estado (v0.3.9):** o app funciona. Veja a v0.3.9 no histórico.\n"
        self.assertEqual(self.troca("README.md", texto), "**Estado (v0.3.10):** o app funciona. Veja a v0.3.9 no histórico.\n")

    def test_cargo_lock_nao_troca_dependencia_com_a_mesma_versao_do_app(self):
        lock = 'name = "windows-version"\nversion = "0.3.9"\n\nname = "nicska"\nversion = "0.3.9"\n'
        self.assertEqual(self.troca("src-tauri/Cargo.lock", lock), 'name = "windows-version"\nversion = "0.3.9"\n\nname = "nicska"\nversion = "0.3.10"\n')

    def test_acha_todas_as_ocorrencias_nos_arquivos_reais_do_repositorio(self):
        """Só lê: pega mudança de formato dos arquivos antes do dia do release, e não depois de gravar metade."""
        plano = bump.planejar(bump.versao_atual(), "999.0.0")
        self.assertEqual(len(plano), len(bump.regras(bump.versao_atual())))
        self.assertTrue(all("999.0.0" in conteudo for conteudo in plano.values()))


class TesteVersao(unittest.TestCase):
    def test_ordem_numerica_e_nao_de_texto(self):
        self.assertGreater(bump.como_tupla("0.3.10", "t"), bump.como_tupla("0.3.9", "t"))

    def test_recusa_o_que_nao_e_xyz_estrito(self):
        for ruim in ["0.3.10-rc1", "0.3.010", "0.3.9\n", "٣.٣.٩", "1.2", "v1.2.3", ""]:
            with self.subTest(ruim=ruim), self.assertRaises(SystemExit):
                bump.como_tupla(ruim, "t")

    def test_package_json_sem_versao_da_mensagem_clara(self):
        with tempfile.TemporaryDirectory() as pasta, mock.patch.object(bump, "RAIZ", Path(pasta)):
            (Path(pasta) / "package.json").write_text('{"name": "x"}', encoding="utf-8")
            with self.assertRaises(SystemExit) as e:
                bump.versao_atual()
            self.assertIn("version", str(e.exception))


class TesteGravar(unittest.TestCase):
    def test_se_um_arquivo_falha_nenhum_real_muda_e_nao_sobra_temporario(self):
        with tempfile.TemporaryDirectory() as pasta, mock.patch.object(bump, "RAIZ", Path(pasta)):
            raiz = Path(pasta)
            (raiz / "a.txt").write_text("velho", encoding="utf-8")
            with self.assertRaises(OSError):
                bump.gravar({"a.txt": "novo", "pasta-que-nao-existe/b.txt": "novo"})
            self.assertEqual((raiz / "a.txt").read_text(encoding="utf-8"), "velho")
            self.assertEqual([p.name for p in raiz.iterdir()], ["a.txt"])

    def test_grava_sem_converter_quebra_de_linha(self):
        with tempfile.TemporaryDirectory() as pasta, mock.patch.object(bump, "RAIZ", Path(pasta)):
            bump.gravar({"a.txt": "x\r\ny\n"})
            self.assertEqual((Path(pasta) / "a.txt").read_bytes(), b"x\r\ny\n")


class TesteTezcat(unittest.TestCase):
    def test_sem_tzt_recusa_antes_de_gravar(self):
        with mock.patch.object(bump.shutil, "which", return_value=None), self.assertRaises(SystemExit):
            bump.exigir_tzt(False)
        with mock.patch.object(bump.shutil, "which", return_value=None):
            bump.exigir_tzt(True)  # --sem-tezcat não precisa dele

    @mock.patch.object(bump_tezcat.mudancas, "assuntos_desde", return_value=[])  # o git não entra neste teste: o `subprocess.run` simulado é só do tzt
    def test_falha_do_tzt_vira_codigo_diferente_de_zero(self, _):
        # Numa pasta temporária: `resumo_do_tezcat` escreve o título da versão no CHANGELOG.md, e sem isto escreveria no CHANGELOG.md DO REPOSITÓRIO a cada rodada.
        with tempfile.TemporaryDirectory() as pasta, mock.patch.object(bump_tezcat, "RAIZ", Path(pasta)), mock.patch.object(bump_tezcat.mudancas, "RAIZ", Path(pasta)):
            (Path(pasta) / "CHANGELOG.md").write_text("# Changelog\n", encoding="utf-8")
            with mock.patch.object(bump_tezcat.subprocess, "run", side_effect=PermissionError("sem permissão")):
                self.assertNotEqual(bump.resumo_do_tezcat("0.3.9", "0.3.10"), 0)
            with mock.patch.object(bump_tezcat.subprocess, "run", side_effect=bump_tezcat.subprocess.TimeoutExpired("tzt", 1)):
                self.assertNotEqual(bump.resumo_do_tezcat("0.3.9", "0.3.10"), 0)
            with mock.patch.object(bump_tezcat.subprocess, "run", return_value=mock.Mock(returncode=3)):
                self.assertEqual(bump.resumo_do_tezcat("0.3.9", "0.3.10"), 3)

    def test_o_teste_nao_toca_no_changelog_do_repositorio(self):
        antes = (Path(bump.RAIZ) / "CHANGELOG.md").read_bytes() if (Path(bump.RAIZ) / "CHANGELOG.md").exists() else None
        self.test_falha_do_tzt_vira_codigo_diferente_de_zero()
        depois = (Path(bump.RAIZ) / "CHANGELOG.md").read_bytes() if (Path(bump.RAIZ) / "CHANGELOG.md").exists() else None
        self.assertEqual(antes, depois)

    def test_concluir_sai_com_1_e_mostra_o_comando_quando_o_tzt_falha(self):
        with mock.patch.object(bump, "resumo_do_tezcat", return_value=2), mock.patch("sys.stderr") as erro:
            self.assertEqual(bump.concluir(False, ("0.3.9", "0.3.10")), 1)
        texto = "".join(c.args[0] for c in erro.write.call_args_list)
        self.assertIn("--changelog-inject --version 0.3.10 --prev-version 0.3.9", texto)
        with mock.patch.object(bump, "resumo_do_tezcat") as roda:
            self.assertEqual(bump.concluir(True, ("0.3.9", "0.3.10")), 0)
            roda.assert_not_called()



class TesteTituloDoChangelog(unittest.TestCase):
    """O tzt só escreve o título `## [versão]` num CHANGELOG novo; o bump o garante num que já existe."""

    def com_changelog(self, texto: str, nova: str = "0.3.11") -> str:
        with tempfile.TemporaryDirectory() as t, mock.patch.object(bump_tezcat, "RAIZ", Path(t)):
            (Path(t) / "CHANGELOG.md").write_bytes(texto.encode("utf-8"))
            bump_tezcat.garantir_titulo_no_changelog(nova, "2026-11-28")
            return (Path(t) / "CHANGELOG.md").read_bytes().decode("utf-8")

    def test_acrescenta_o_titulo_abaixo_do_cabecalho(self):
        novo = self.com_changelog("# Changelog\n\n## [0.3.10] (2026-11-27)\n\ntexto\n")
        self.assertEqual(novo, "# Changelog\n\n## [0.3.11] (2026-11-28)\n\n## [0.3.10] (2026-11-27)\n\ntexto\n")

    def test_nao_repete_um_titulo_que_ja_existe(self):
        texto = "# Changelog\n\n## [0.3.11] (2026-11-20)\n\ntexto\n"
        self.assertEqual(self.com_changelog(texto), texto)

    def test_mantem_crlf(self):
        novo = self.com_changelog("# Changelog\r\n\r\n## [0.3.10] (x)\r\n")
        self.assertEqual(novo, "# Changelog\r\n\r\n## [0.3.11] (2026-11-28)\r\n\r\n## [0.3.10] (x)\r\n")
        self.assertNotIn("\n", novo.replace("\r\n", ""))  # nenhuma quebra solta: o arquivo continua todo em CRLF

    def test_aceita_uma_so_quebra_depois_do_cabecalho(self):
        novo = self.com_changelog("# Changelog\n## [0.3.10] (x)\n")
        self.assertEqual(novo, "# Changelog\n\n## [0.3.11] (2026-11-28)\n\n## [0.3.10] (x)\n")

    def test_sem_o_cabecalho_falha_em_vez_de_calar(self):
        with self.assertRaises(ValueError):
            self.com_changelog("## [0.3.10] (x)\n")
        with self.assertRaises(ValueError):
            self.com_changelog("# Changelog")

    def test_falha_ao_preparar_o_changelog_vira_codigo_2_sem_traceback(self):
        """Um CHANGELOG ilegível (fora de UTF-8) ou sem cabeçalho cai no aviso e no código 2, como a falha do próprio tzt."""
        with mock.patch.object(bump_tezcat, "garantir_titulo_no_changelog", side_effect=UnicodeDecodeError("utf-8", b"\xff", 0, 1, "x")):
            self.assertEqual(bump.resumo_do_tezcat("0.3.10", "0.3.11"), 2)
        with mock.patch.object(bump_tezcat, "garantir_titulo_no_changelog", side_effect=ValueError("sem cabeçalho")):
            self.assertEqual(bump.resumo_do_tezcat("0.3.10", "0.3.11"), 2)

    def test_sem_changelog_nao_faz_nada(self):
        with tempfile.TemporaryDirectory() as t, mock.patch.object(bump_tezcat, "RAIZ", Path(t)):
            bump_tezcat.garantir_titulo_no_changelog("0.3.11")
            self.assertFalse((Path(t) / "CHANGELOG.md").exists())


if __name__ == "__main__":
    unittest.main()
