"""Testes de caracterização do tools/verificar-movimento.py: as mensagens e o código de saída."""

import tempfile
import unittest
from pathlib import Path
from unittest import mock

from apoio_testes import carregar, rodar_main

vm = carregar("verificar-movimento.py")

CSS_BOM = """/* animation: x; fora, mas comentado */
.a { transition: opacity var(--duracao) ease; }
@media (prefers-reduced-motion: no-preference) {
  .b { animation: gira 1s; transform: rotate(1deg); transition: color 1s; }
  @keyframes gira { to { transform: rotate(1turn); } }
}
.c { text-transform: uppercase; -webkit-transition: none; }
"""


class TesteVerificarMovimento(unittest.TestCase):
    def setUp(self):
        self.src = Path(self.enterContext(tempfile.TemporaryDirectory())) / "src"

    def rodar(self, arquivos):
        """(saída, código de saída) do main() numa árvore src/ temporária com os arquivos dados."""
        for nome, texto in arquivos.items():
            (self.src / nome).parent.mkdir(parents=True, exist_ok=True)
            (self.src / nome).write_text(texto, encoding="utf-8")
        with mock.patch.multiple(vm, RAIZ=self.src.parent, SRC=self.src, MOVIMENTO=self.src / "lib" / "movimento.css",
                                 PERMITIDOS={self.src / "lib" / "Estado.svelte"}):
            return rodar_main(vm)

    def test_projeto_real_passa(self):
        saida, codigo = rodar_main(vm)
        self.assertIsNone(codigo)
        self.assertTrue(saida.endswith("Movimento consistente: tudo que se move respeita 'reduzir movimento'.\n"))

    def test_tudo_certo(self):
        saida, codigo = self.rodar({
            "lib/movimento.css": CSS_BOM,
            "lib/A.svelte": "<div class='x'></div>\n<!-- transition: nada -->\n",
            "lib/Estado.svelte": "<style>.g{animation: x 1s} @media (prefers-reduced-motion: reduce){}</style>",
        })
        self.assertIsNone(codigo)
        self.assertEqual(saida, "verificados: movimento.css + 2 componentes (permitidos: src/lib/Estado.svelte)\n"
                                "Movimento consistente: tudo que se move respeita 'reduzir movimento'.\n")

    def test_problemas_em_movimento_css(self):
        css = """.a { animation: x 1s; }
.b { transition: color 1s; }
.c {
  transform: none;
}
@keyframes k { }
@media (prefers-reduced-motion: no-preference) { .d { transition: x 1s } }
.e { transition: opacity var(--duracao); }
"""
        saida, codigo = self.rodar({"lib/movimento.css": css})
        self.assertEqual(codigo, 1)
        self.assertEqual(saida, "verificados: movimento.css + 0 componentes (permitidos: src/lib/Estado.svelte)\n\n"
                                "4 problema(s):\n"
                                "  - movimento.css:1: 'animation:' fora de @media (prefers-reduced-motion: no-preference)\n"
                                "  - movimento.css:2: transition sem var(--duracao) e fora do bloco no-preference\n"
                                "  - movimento.css:4: 'transform:' fora de @media (prefers-reduced-motion: no-preference)\n"
                                "  - movimento.css:6: '@keyframes' fora de @media (prefers-reduced-motion: no-preference)\n")

    def test_transition_sem_ponto_e_virgula(self):
        self.assertEqual(vm.verificar_movimento_css(".a { transition: x var(--duracao) }"),
                         ["movimento.css:1: transition sem var(--duracao) e fora do bloco no-preference"])

    def test_movimento_fora_de_movimento_css_e_falta_do_arquivo(self):
        saida, codigo = self.rodar({
            "lib/B.svelte": "<style>\n.x { transition : all 1s; }\n</style>\n",
            "lib/Estado.svelte": "<style>.g{animation: x 1s}</style>",
            "rotas/c.ts": "const s = 'transform: scale(2)';\n",
            "z.css": "/* transform: x */ .t { text-transform: none }",
        })
        self.assertEqual(codigo, 1)
        self.assertEqual(saida, "verificados: movimento.css + 2 componentes (permitidos: src/lib/Estado.svelte)\n\n"
                                "4 problema(s):\n"
                                "  - falta src/lib/movimento.css\n"
                                "  - src/lib/B.svelte:2: 'transition :' fora de movimento.css\n"
                                "  - src/lib/Estado.svelte:1: 'animation:' fora de movimento.css\n"
                                "  - src/rotas/c.ts:1: 'transform:' fora de movimento.css\n")

    def test_blocos(self):
        self.assertEqual(vm.blocos("a{b;c{d}}e;f{}"), [(5, 7, "c"), (1, 8, "a"), (12, 13, "f")])


if __name__ == "__main__":
    unittest.main()
