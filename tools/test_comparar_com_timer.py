#!/usr/bin/env python3
"""Testes de tools/comparar-com-timer.py.  Uso:  python3 tools/test_comparar_com_timer.py"""
import contextlib
import importlib.util
import io
import json
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("comparar", Path(__file__).resolve().parent / "comparar-com-timer.py")
c = importlib.util.module_from_spec(spec)
spec.loader.exec_module(c)
PADRAO = c.Criterios(10, 95)


def backup(*tentativas, percursos=None):
    return {
        "formato": "nicska-backup/1",
        "percursos": percursos or [{"id": "p1", "nome": "Bill Drill"}],
        "tentativas": [{"id": f"t{i}", "percurso_id": "p1", "quando": 1000 + i, "disparos_ms": d} for i, d in enumerate(tentativas)],
    }


class Testes(unittest.TestCase):
    def test_segundos_com_virgula_ou_ponto(self):
        self.assertEqual(c.ler_segundos("1,48 1.73  2"), [1480, 1730, 2000])

    def test_dentro_da_tolerancia_e_contagem(self):
        app = c.tentativas_do_percurso(backup([1480, 1735], [1500]), None)
        res = PADRAO.comparar(app, [{"n": 1, "grupo": "", "timer": [1480, 1730]}, {"n": 2, "grupo": "", "timer": [1500]}])
        r = PADRAO.resumo(res)
        self.assertEqual(res[0]["difs"], [0, 5])
        self.assertTrue(r["passa_contagem"] and r["passa_tempo"])
        self.assertEqual(r["maior_dif_ms"], 5)

    def test_diferenca_maior_que_a_tolerancia_reprova(self):
        app = c.tentativas_do_percurso(backup([1480, 1750]), None)
        res = PADRAO.comparar(app, [{"n": 1, "grupo": "", "timer": [1480, 1730]}])
        r = PADRAO.resumo(res)
        self.assertTrue(r["passa_contagem"])
        self.assertFalse(r["passa_tempo"])

    def test_contagem_diferente_conta_contra_os_95_por_cento(self):
        app = c.tentativas_do_percurso(backup(*[[1000, 1200]] * 18, [1000], [1000, 1200, 1400]), None)
        linhas = [{"n": i + 1, "grupo": "", "timer": [1000, 1200]} for i in range(20)]
        r = PADRAO.resumo(PADRAO.comparar(app, linhas))
        self.assertEqual((r["contagem_igual"], r["tentativas"]), (18, 20))
        self.assertFalse(r["passa_contagem"])  # 90% < 95%
        self.assertTrue(c.Criterios(10, 90).resumo(PADRAO.comparar(app, linhas))["passa_contagem"])

    def test_tentativas_ordenadas_da_mais_antiga_para_a_mais_nova(self):
        b = backup([1], [2], [3])
        b["tentativas"].reverse()
        self.assertEqual([t["disparos_ms"][0] for t in c.tentativas_do_percurso(b, None)], [1, 2, 3])

    def test_n_que_nao_existe_vira_erro_e_fica_fora_das_contas(self):
        app = c.tentativas_do_percurso(backup([1000]), None)
        res = PADRAO.comparar(app, [{"n": 5, "grupo": "", "timer": [1000]}])
        self.assertIn("erro", res[0])
        self.assertEqual(PADRAO.resumo(res)["tentativas"], 0)

    def test_latencia_anulada_compara_o_primeiro_disparo_por_grupo(self):
        app = c.tentativas_do_percurso(backup([1000], [1004], [1001]), None)
        linhas = [{"n": 1, "grupo": "celular", "timer": [1000]}, {"n": 2, "grupo": "bluetooth", "timer": [1000]}, {"n": 3, "grupo": "celular", "timer": [1000]}]
        g = PADRAO.resumo(PADRAO.comparar(app, linhas))["primeiro_por_grupo_ms"]
        self.assertEqual(g, {"celular": 0.5, "bluetooth": 4})

    def test_percurso_ambiguo_pede_o_nome(self):
        b = backup([1], percursos=[{"id": "p1", "nome": "A"}, {"id": "p2", "nome": "B"}])
        with self.assertRaises(SystemExit):
            c.tentativas_do_percurso(b, None)
        self.assertEqual(len(c.tentativas_do_percurso(b, "a")), 1)

    def test_ponta_a_ponta_pelo_arquivo(self):
        with tempfile.TemporaryDirectory() as d:
            (Path(d) / "b.json").write_text(json.dumps(backup([1480, 1735])), encoding="utf-8")
            (Path(d) / "t.csv").write_text("n;grupo;disparos_s\n1;celular;1,48 1,73\n", encoding="utf-8")
            with contextlib.redirect_stdout(io.StringIO()) as s:
                codigo = c.principal([str(Path(d) / "b.json"), str(Path(d) / "t.csv")])
            self.assertEqual(codigo, 0)
            self.assertIn("PASSA", s.getvalue())


# Caracterização: a saída inteira (código de saída, tabela, resumo e mensagens de erro) de casos que cobrem todos os ramos.
PERCURSOS = [{"id": "p1", "nome": "Bill Drill"}, {"id": "p2", "nome": "El Presidente"}]
TENTATIVAS = [
    {"id": "t1", "percurso_id": "p1", "quando": 5, "disparos_ms": [1480, 1735, 1990]},
    {"id": "t0", "percurso_id": "p1", "quando": 5, "disparos_ms": [1500, 1760]},
    {"id": "t2", "percurso_id": "p1", "quando": 3, "disparos_ms": []},
    {"id": "t3", "percurso_id": "p1", "quando": 9, "disparos_ms": [1004, 1300]},
    {"id": "t4", "percurso_id": "p2", "quando": 1, "disparos_ms": [900]},
]
B = {"formato": "nicska-backup/1", "percursos": PERCURSOS, "tentativas": TENTATIVAS}
VAZIO = {"formato": "nicska-backup/1", "percursos": [], "tentativas": []}
CSV = "n;grupo;disparos_s\n1;;\n1;celular;1,48\n2;bluetooth;1.50 1,75\n3;celular;1,48 1,73 1,99\n;x;1\n4;vizinho;1,00 1,30\n7;celular;1\n"
CABECA = "n;grupo;disparos_s\n"
CASOS = [
    (B, CSV, "--percurso", "bill drill"),
    (B, CSV, "--percurso", "bill drill", "--tolerancia-ms", "30", "--meta-contagem", "50"),
    (B, CABECA + "4;;1,004 1,3\n", "--percurso", "BILL DRILL"),
    (B, CABECA + "4;a;1,004 1,3\n", "--percurso", "Bill Drill"),
    (B, CABECA + "9;a;1\n", "--percurso", "Bill Drill"),
    (B, CABECA + "1;a;1\n"),
    (B, CABECA + "1;a;1\n", "--percurso", "Nada"),
    (VAZIO, CABECA + "1;a;1\n", "--percurso", "x"),
    (VAZIO, CABECA + "1;a;1\n"),
    ({"formato": "outro"}, "n\n"),
    ({}, "n\n"),
    (B, CABECA + "1;a;1\n2;a;x\n", "--percurso", "El Presidente"),
    (B, CABECA + "z;a;1\n", "--percurso", "El Presidente"),
    (B, CABECA + "1;a;0,9\n", "--percurso", "El Presidente"),
    (B, CABECA + "1;a;\n", "--percurso", "El Presidente"),
    (B, CABECA + "2;a;1,40\n4;b;1,00 1,25\n1;c;\n", "--percurso", "Bill Drill"),
]
ESPERADO = [
    (
        '1\n'
        '  n grupo      timer   app  diferenças por disparo (ms, app − timer)\n'
        '  1 celular        1     0  ?? contagem diferente (faltou 1, sobrou 0)\n'
        '  2 bluetooth      2     2  ok +0 +10\n'
        '  3 celular        3     3  ok +0 +5 +0\n'
        '  4 vizinho        2     2  ok +4 +0\n'
        '  7 celular    não há tentativa 7 no app (há 4)\n'
        '\n'
        'Contagem igual: 3/4 (75.0%), meta 95%: NÃO PASSA\n'
        'Tempo: 7/7 disparos dentro de ±10 ms, maior diferença 10 ms: PASSA\n'
        '1º disparo, diferença média (app − timer) por grupo:\n'
        '  bluetooth    +0.0 ms\n'
        '  celular      +0.0 ms\n'
        '  vizinho      +4.0 ms\n'
        '  entre grupos: 4.0 ms (meta da latência anulada: até ~10 ms)\n'
    ),
    (
        '0\n'
        '  n grupo      timer   app  diferenças por disparo (ms, app − timer)\n'
        '  1 celular        1     0  ?? contagem diferente (faltou 1, sobrou 0)\n'
        '  2 bluetooth      2     2  ok +0 +10\n'
        '  3 celular        3     3  ok +0 +5 +0\n'
        '  4 vizinho        2     2  ok +4 +0\n'
        '  7 celular    não há tentativa 7 no app (há 4)\n'
        '\n'
        'Contagem igual: 3/4 (75.0%), meta 50%: PASSA\n'
        'Tempo: 7/7 disparos dentro de ±30 ms, maior diferença 10 ms: PASSA\n'
        '1º disparo, diferença média (app − timer) por grupo:\n'
        '  bluetooth    +0.0 ms\n'
        '  celular      +0.0 ms\n'
        '  vizinho      +4.0 ms\n'
        '  entre grupos: 4.0 ms (meta da latência anulada: até ~10 ms)\n'
    ),
    (
        '0\n'
        '  n grupo      timer   app  diferenças por disparo (ms, app − timer)\n'
        '  4                2     2  ok +0 +0\n'
        '\n'
        'Contagem igual: 1/1 (100.0%), meta 95%: PASSA\n'
        'Tempo: 2/2 disparos dentro de ±10 ms, maior diferença 0 ms: PASSA\n'
    ),
    (
        '0\n'
        '  n grupo      timer   app  diferenças por disparo (ms, app − timer)\n'
        '  4 a              2     2  ok +0 +0\n'
        '\n'
        'Contagem igual: 1/1 (100.0%), meta 95%: PASSA\n'
        'Tempo: 2/2 disparos dentro de ±10 ms, maior diferença 0 ms: PASSA\n'
    ),
    (
        '1\n'
        '  n grupo      timer   app  diferenças por disparo (ms, app − timer)\n'
        '  9 a          não há tentativa 9 no app (há 4)\n'
        '\n'
        'Contagem igual: 0/0 (0.0%), meta 95%: NÃO PASSA\n'
    ),
    (
        "'SystemExit: o backup tem mais de um percurso: use --percurso NOME (há: Bill Drill, El Presidente)'\n"
    ),
    (
        '"SystemExit: percurso \'Nada\' não está no backup (há: Bill Drill, El Presidente)"\n'
    ),
    (
        '"SystemExit: percurso \'x\' não está no backup (há: nenhum)"\n'
    ),
    (
        "'SystemExit: o backup tem mais de um percurso: use --percurso NOME (há: )'\n"
    ),
    (
        "'SystemExit: não é um backup do Nicska (formato nicska-backup/1)'\n"
    ),
    (
        "'SystemExit: não é um backup do Nicska (formato nicska-backup/1)'\n"
    ),
    (
        '"SystemExit: <d>/t.csv, linha 3: could not convert string to float: \'x\'"\n'
    ),
    (
        '"SystemExit: <d>/t.csv, linha 2: invalid literal for int() with base 10: \'z\'"\n'
    ),
    (
        '0\n'
        '  n grupo      timer   app  diferenças por disparo (ms, app − timer)\n'
        '  1 a              1     1  ok +0\n'
        '\n'
        'Contagem igual: 1/1 (100.0%), meta 95%: PASSA\n'
        'Tempo: 1/1 disparos dentro de ±10 ms, maior diferença 0 ms: PASSA\n'
    ),
    (
        '1\n'
        '  n grupo      timer   app  diferenças por disparo (ms, app − timer)\n'
        '\n'
        'Contagem igual: 0/0 (0.0%), meta 95%: NÃO PASSA\n'
    ),
    (
        '1\n'
        '  n grupo      timer   app  diferenças por disparo (ms, app − timer)\n'
        '  2 a              1     2  ?? contagem diferente (faltou 0, sobrou 1)\n'
        '  4 b              2     2  !! +4 +50\n'
        '\n'
        'Contagem igual: 1/2 (50.0%), meta 95%: NÃO PASSA\n'
        'Tempo: 1/2 disparos dentro de ±10 ms, maior diferença 50 ms: NÃO PASSA\n'
        '1º disparo, diferença média (app − timer) por grupo:\n'
        '  a            +100.0 ms\n'
        '  b            +4.0 ms\n'
        '  entre grupos: 96.0 ms (meta da latência anulada: até ~10 ms)\n'
    ),
]


def executar(argv: list[str]) -> str:
    """O código de saída (ou a mensagem do SystemExit) seguido do que o script imprimiu."""
    s = io.StringIO()
    try:
        with contextlib.redirect_stdout(s):
            codigo = c.principal(argv)
    except SystemExit as e:
        codigo = "SystemExit: " + str(e)
    return repr(codigo) + "\n" + s.getvalue()


def rodar(caso: tuple) -> str:
    """Grava o backup e o CSV do caso num diretório temporário e roda o script por eles (com o resto do caso como opções)."""
    b, csv_texto, *extra = caso
    with tempfile.TemporaryDirectory() as d:
        (Path(d) / "b.json").write_text(json.dumps(b), encoding="utf-8")
        (Path(d) / "t.csv").write_text(csv_texto, encoding="utf-8")
        return executar([str(Path(d) / "b.json"), str(Path(d) / "t.csv"), *extra]).replace(d, "<d>")


class Caracterizacao(unittest.TestCase):
    def test_saida_identica_em_todos_os_casos(self):
        self.assertEqual(len(CASOS), len(ESPERADO))
        for i, (caso, esperado) in enumerate(zip(CASOS, ESPERADO)):
            with self.subTest(caso=i):
                self.assertEqual(rodar(caso), esperado)


if __name__ == "__main__":
    unittest.main()
