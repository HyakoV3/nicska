"""Testes de caracterização do tools/verificar-traducoes.py: as mensagens e o código de saída."""

import tempfile
import unittest
from pathlib import Path
from unittest import mock

from apoio_testes import carregar, rodar_main

vt = carregar("verificar-traducoes.py")

PT = """export const pt = {
  "a.b": "Olá {nome}",
  c: "sem nada",
  "plural.tiro.um": "{n} tiro",
  "plural.tiro.outros": "{n} tiros",
  "plural.dia.um": "um dia",
  "plural.x.y": "não é sufixo",
  e: "aspas \\"escapadas\\" {x}",
};
"""


class TesteVerificarTraducoes(unittest.TestCase):
    def setUp(self):
        self.pasta = Path(self.enterContext(tempfile.TemporaryDirectory()))

    def rodar(self, arquivos):
        """(saída, código de saída) do main() numa pasta i18n temporária com os arquivos dados."""
        for nome, texto in arquivos.items():
            (self.pasta / nome).write_text(texto, encoding="utf-8")
        with mock.patch.object(vt, "PASTA", self.pasta):
            return rodar_main(vt)

    def test_projeto_real_passa(self):
        saida, codigo = rodar_main(vt)
        self.assertIsNone(codigo)
        self.assertTrue(saida.endswith("\nTraduções consistentes.\n"))

    def test_tudo_certo(self):
        pt = PT.replace('  "plural.dia.um": "um dia",\n', "")
        saida, codigo = self.rodar({"pt.ts": pt, "en.ts": pt.replace("Olá", "Hi"), "index.svelte.ts": "x: 'y'"})
        self.assertIsNone(codigo)
        self.assertEqual(saida, "idiomas: en, pt | chaves em pt: 6\nTraduções consistentes.\n")

    def test_problemas(self):
        en = PT.replace("{nome}", "{name}").replace('  c: "sem nada",\n', '  d: "extra",\n  "z.z": "mais",\n')
        es = PT.replace('  e: "aspas \\"escapadas\\" {x}",\n', "").replace("{n} tiros", "{n} {m} tiros")
        saida, codigo = self.rodar({"pt.ts": PT, "en.ts": en, "es.ts": es, "pt-BR.ts": PT})
        self.assertEqual(codigo, 1)
        self.assertEqual(saida, "idiomas: en, es, pt, pt-BR | chaves em pt: 7\n\n"
                                "10 problema(s):\n"
                                "  - en: falta a chave 'c'\n"
                                "  - en: chave 'd' não existe em pt\n"
                                "  - en: chave 'z.z' não existe em pt\n"
                                "  - en: 'a.b' tem parâmetros ['name'], esperado ['nome']\n"
                                "  - en: a chave de plural 'plural.dia' não tem a forma '.outros'\n"
                                "  - es: falta a chave 'e'\n"
                                "  - es: 'plural.tiro.outros' tem parâmetros ['m', 'n'], esperado ['n']\n"
                                "  - es: a chave de plural 'plural.dia' não tem a forma '.outros'\n"
                                "  - pt: a chave de plural 'plural.dia' não tem a forma '.outros'\n"
                                "  - pt-BR: a chave de plural 'plural.dia' não tem a forma '.outros'\n")


if __name__ == "__main__":
    unittest.main()
