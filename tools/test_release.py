"""Testes do tools/release.py: escolha da versão, do -rcN, das verificações, da PR e a simulação (nunca abre PR nem cria tag)."""

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import release  # noqa: E402
import release_tag  # noqa: E402
import release_versao  # noqa: E402


def c(assunto: str, corpo: str = "") -> release_versao.Commit:
    return (assunto, corpo)


class TesteVersao(unittest.TestCase):
    def test_no_0x_feat_e_fix_sobem_so_o_patch(self):
        self.assertEqual(release_versao.proxima_versao("0.1.12", [c("feat(x): a")])[0], "0.1.13")
        self.assertEqual(release_versao.proxima_versao("0.1.12", [c("fix: a"), c("docs: b")])[0], "0.1.13")
        self.assertEqual(release_versao.proxima_versao("0.1.9", [c("chore: a")])[0], "0.1.10")

    def test_no_0x_quebra_de_compatibilidade_sobe_o_menor(self):
        self.assertEqual(release_versao.proxima_versao("0.1.12", [c("feat(x)!: a")])[0], "0.2.0")
        self.assertEqual(release_versao.proxima_versao("0.1.12", [c("fix: a", "BREAKING CHANGE: b")])[0], "0.2.0")

    def test_a_partir_do_1_0_vale_o_semver(self):
        self.assertEqual(release_versao.proxima_versao("1.2.3", [c("feat: a")])[0], "1.3.0")
        self.assertEqual(release_versao.proxima_versao("1.2.3", [c("fix: a")])[0], "1.2.4")
        self.assertEqual(release_versao.proxima_versao("1.2.3", [c("fix!: a")])[0], "2.0.0")

    def test_sem_commits_nao_sugere(self):
        self.assertIsNone(release_versao.proxima_versao("0.1.12", []))

    def test_rc_e_global_e_ignora_tags_finais(self):
        self.assertEqual(release_versao.proximo_rc(["v0.1.9-rc10", "v0.1.12-rc36", "v0.1.8-rc9", "v0.2.0"]), 37)
        self.assertEqual(release_versao.proximo_rc([]), 1)

    def test_version_code_e_nome_da_tag(self):
        # o versionCode do Android do app: 0.1.9 saiu como 1009, 0.1.12 como 1012 (conferido nos APKs dos releases)
        self.assertEqual(release_versao.version_code("0.1.9"), 1009)
        self.assertEqual(release_versao.version_code("0.1.12"), 1012)
        self.assertEqual(release_versao.nome_da_tag("0.1.13", 37), "v0.1.13-rc37")
        self.assertEqual(release_versao.nome_da_tag("0.1.13", None), "v0.1.13")

    def test_checks_que_faltam(self):
        ok = "\n".join(f"success\t{n}" for n in release_versao.CHECKS)
        self.assertEqual(release_versao.checks_que_faltam(ok), [])
        parcial = ok.replace("success\tTimer", "failure\tTimer")
        self.assertEqual(release_versao.checks_que_faltam(parcial), ["Timer num Chrome de verdade"])
        self.assertEqual(release_versao.checks_que_faltam(""), release_versao.CHECKS)


class TesteComandos(unittest.TestCase):
    def test_pr_no_padrao_do_repositorio_e_sem_coautoria(self):
        cmd = release_versao.comando_da_pr("0.1.13", release.corpo_da_pr("0.1.13", ["fix: a (#1)"]))
        self.assertEqual(cmd[cmd.index("--title") + 1], "chore(release): versão 0.1.13 com o CHANGELOG e o resultado do Tezcat")
        texto = " ".join(cmd)
        self.assertNotIn("Co-Authored-By", texto)
        self.assertNotIn("Generated with", texto)

    def test_assignee_e_etiqueta_chore_vao_pela_api(self):
        assignee, etiqueta = release_versao.comandos_de_marcacao("https://github.com/HyakoV3/nicska/pull/147", "HyakoV3")
        self.assertEqual(assignee[-1], "assignees[]=HyakoV3")
        self.assertIn("repos/HyakoV3/nicska/issues/147/assignees", " ".join(assignee))
        self.assertEqual(etiqueta[-1], "labels[]=chore")
        self.assertTrue(all(c[:4] == ["gh", "api", "-X", "POST"] for c in (assignee, etiqueta)))

    def test_artefatos_do_release(self):
        self.assertEqual(release_versao.faltam_artefatos(["nicska-0.1.13.apk", "SHA256SUMS"], "0.1.13"), ["nicska-0.1.13.aab"])
        self.assertEqual(release_versao.faltam_artefatos(["nicska-0.1.13.apk", "nicska-0.1.13.aab", "SHA256SUMS"], "0.1.13"), [])

    def test_conferir_soma(self):
        with tempfile.TemporaryDirectory() as t:
            p = Path(t)
            (p / "a.apk").write_bytes(b"x")
            ok = "2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881"
            (p / "SHA256SUMS").write_text(f"{ok}  a.apk\n{ok}  b.aab\n", encoding="utf-8")
            self.assertEqual(release_versao.conferir_soma(p), ["b.aab: listado no SHA256SUMS, mas não baixado"])
            (p / "SHA256SUMS").write_text("0" * 64 + "  a.apk\n", encoding="utf-8")
            self.assertEqual(release_versao.conferir_soma(p), ["a.apk: a soma não bate"])

    def test_simulacao_nao_abre_pr_nem_cria_tag(self):
        chamadas = []

        def falso(*cmd, **kw):
            chamadas.append(cmd)
            return subprocess.CompletedProcess(cmd, 0, "", "")

        with mock.patch.object(subprocess, "run", side_effect=falso), mock.patch.object(release_tag, "rodar", side_effect=lambda *a, **k: chamadas.append(a) or ("v0.1.9\n" if a[:3] == ("git", "tag", "--list") and a[3] == "v*" else "")), \
             mock.patch.object(release_tag.bump, "versao_atual", return_value="0.1.13"), mock.patch.object(release_tag, "conferir_na_main_atualizada"):
            args = release.argumentos(["tag"])
            self.assertFalse(args.aplicar)
            self.assertEqual(release.cmd_tag(args), 0)
        perigosas = [a for a in chamadas if a[:2] in (("git", "push"),) or a[:3] == ("git", "tag", "-a") or a[:3] == ("gh", "pr", "create")]
        self.assertEqual(perigosas, [])


if __name__ == "__main__":
    unittest.main()
