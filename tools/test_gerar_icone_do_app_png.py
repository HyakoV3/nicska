#!/usr/bin/env python3
"""Testes da silhueta monocromática de tools/gerar-icone-do-app-png.py (só Pillow; não rodam o `tauri icon`).

Uso:  python3 tools/test_gerar_icone_do_app_png.py
"""
import importlib.util
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from PIL import Image

AQUI = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("gerar_icone_do_app_png", AQUI / "gerar-icone-do-app-png.py")
g = importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)


class SilhuetaMono(unittest.TestCase):
    def test_claro_e_vermelho_ficam_opacos_e_preto_e_vazio_ficam_transparentes(self):
        im = Image.new("RGBA", (5, 1))
        # branco, vermelho, cinza da base, preto do contorno, vazio (preto transparente)
        im.putdata([(255, 255, 255, 255), (255, 0, 0, 255), (183, 183, 183, 255), (0, 0, 0, 255), (0, 0, 0, 0)])
        s = g.silhueta_mono(im)
        self.assertEqual([s.getpixel((i, 0)) for i in range(5)],
                         [(255, 255, 255, 255)] * 3 + [(255, 255, 255, 0)] * 2)

    def test_so_o_alfa_varia_e_o_resto_e_branco_puro(self):
        im = Image.new("RGBA", (3, 1), (200, 30, 30, 128))
        s = g.silhueta_mono(im)
        self.assertEqual({s.getpixel((i, 0))[:3] for i in range(3)}, {(255, 255, 255)})
        self.assertAlmostEqual(s.getpixel((0, 0))[3], 128, delta=1, msg="meio-transparente continua assim")


class Monocromaticos(unittest.TestCase):
    def test_gera_as_cinco_densidades_dentro_da_zona_segura(self):
        simbolo = Image.new("RGBA", (400, 400), (255, 255, 255, 255))
        with tempfile.TemporaryDirectory() as t:
            res = Path(t)
            for dens in g.TAMANHOS:
                (res / f"mipmap-{dens}").mkdir()
            with mock.patch.object(g, "RES", res):
                g.gerar_monocromaticos(simbolo)
            for dens, lado in {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}.items():
                im = Image.open(res / f"mipmap-{dens}" / "ic_launcher_monochrome.png")
                self.assertEqual(im.size, (lado, lado))
                x0, y0, x1, y1 = im.getchannel("A").getbbox()
                self.assertLessEqual(x1 - x0, round(lado * g.ZONA_SEGURA) + 1, "não passa da zona segura de 66 dp")

    def test_o_xml_adaptativo_declara_o_monocromatico(self):
        self.assertIn('<monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>', g.XML_ADAPTATIVO)


class Main(unittest.TestCase):
    """O main() inteiro, com o `tauri icon` trocado por uma imitação: que arquivos cada modo grava, e em que tamanho."""

    def setUp(self):
        t = tempfile.TemporaryDirectory()
        self.addCleanup(t.cleanup)
        self.raiz = Path(t.name)
        for pasta in ["static", "design/icone", "res/values", "res/mipmap-anydpi-v26", *(f"res/mipmap-{d}" for d in g.TAMANHOS)]:
            (self.raiz / pasta).mkdir(parents=True)
        simbolo = Image.new("RGBA", (300, 200), (0, 0, 0, 0))
        simbolo.paste((255, 255, 255, 255), (50, 20, 250, 180))
        simbolo.save(self.raiz / "simbolo.png")

    def roda(self, *opcoes: str) -> dict[str, tuple[int, int]]:
        raiz = self.raiz
        with mock.patch.multiple(g, RAIZ=raiz, RES=raiz / "res", COR=raiz / "simbolo.png"), mock.patch.object(g.sys, "argv", ["x", *opcoes]), \
                mock.patch.object(g.subprocess, "run") as tauri, mock.patch("builtins.print"):
            g.main()
        self.chamadas = [c.args[0][:3] + [Path(c.args[0][3]).name] for c in tauri.call_args_list]
        return {str(p.relative_to(raiz)): Image.open(p).size for p in raiz.rglob("*.png") if p.name != "simbolo.png"} | \
            {str(p.relative_to(raiz)): (0, 0) for p in raiz.rglob("*.xml")}

    def test_tudo_grava_favicon_base_do_tauri_e_os_mipmaps(self):
        arquivos = self.roda()
        self.assertEqual(self.chamadas, [["npx", "tauri", "icon", "app-1024.png"]])
        esperado = {"static/favicon.png": (256, 256), "design/icone/app-1024.png": (1024, 1024),
                    "res/mipmap-anydpi-v26/ic_launcher.xml": (0, 0), "res/values/ic_launcher_background.xml": (0, 0)}
        for dens, leg in g.TAMANHOS.items():
            adapt = round(leg * 108 / 48)
            esperado |= {f"res/mipmap-{dens}/ic_launcher.png": (leg, leg), f"res/mipmap-{dens}/ic_launcher_round.png": (leg, leg),
                         f"res/mipmap-{dens}/ic_launcher_foreground.png": (adapt, adapt), f"res/mipmap-{dens}/ic_launcher_monochrome.png": (adapt, adapt)}
        self.assertEqual(arquivos, esperado)

    def test_so_monocromatico_grava_so_o_adaptativo_e_nao_roda_o_tauri(self):
        arquivos = self.roda("--so-monocromatico")
        self.assertEqual(self.chamadas, [])
        self.assertEqual(sorted({Path(a).name for a in arquivos}), ["ic_launcher.xml", "ic_launcher_foreground.png", "ic_launcher_monochrome.png"])
        self.assertEqual(len(arquivos), 11)


if __name__ == "__main__":
    unittest.main()
