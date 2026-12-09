"""As duas saídas do tools/contraste.py: a tabela para o terminal (com o resumo) e a de Markdown (docs/design-tokens.md).

`medidas` é a lista de (nome da paleta, razão ou None, passou) de um par, no claro e no escuro; no alto contraste, a
`medida` é (razão, passou)."""


def celula_texto(medida):
    n, r, ok = medida
    return f"{n}: {'sem token' if r is None else f'{r:5.2f}:1 ' + ('ok' if ok else 'FALHA')}"


def celula_markdown(medida):
    _, r, ok = medida
    return "—" if r is None else f"{r:.2f}:1 {'✓' if ok else '✗'}"


class SaidaTexto:
    """A tabela para o terminal, com o resumo no fim."""

    def estilo(self, nome):
        print(f"\n== Estilo {nome} ==")

    def par(self, par, medidas):
        print(f"{par.fg + ' / ' + par.bg:<32} (meta {par.minimo}:1)  {'  '.join(map(celula_texto, medidas))}")

    def alto_contraste(self):
        print("\n== Modo alto contraste (metas AAA) ==")

    def par_alto(self, par, medida):
        r, ok = medida
        print(f"{par.fg + ' / ' + par.bg:<32} (meta {par.minimo}:1)  {r:5.2f}:1 {'ok' if ok else 'FALHA'}")

    def resumo(self, falhas):
        print("\nTudo dentro da meta." if falhas == 0 else f"\n{falhas} problema(s) encontrado(s).")


class SaidaMarkdown:
    """A tabela em Markdown, para docs/design-tokens.md (sem resumo)."""

    def estilo(self, nome):
        print(f"\n#### Estilo `{nome}`\n")
        print("| Par (texto / fundo) | Uso | Meta | Claro | Escuro |")
        print("|---|---|---|---|---|")

    def par(self, par, medidas):
        claro, escuro = map(celula_markdown, medidas)
        print(f"| `{par.fg}` / `{par.bg}` | {par.desc} | {par.minimo}:1 | {claro} | {escuro} |")

    def alto_contraste(self):
        print("\n#### Modo `alto-contraste` (metas AAA)\n")
        print("| Par (texto / fundo) | Uso | Meta | Contraste |")
        print("|---|---|---|---|")

    def par_alto(self, par, medida):
        r, ok = medida
        print(f"| `{par.fg}` / `{par.bg}` | {par.desc} | {par.minimo}:1 | {r:.2f}:1 {'✓' if ok else '✗'} |")

    def resumo(self, _falhas):
        pass
