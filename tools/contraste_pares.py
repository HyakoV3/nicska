"""Os pares de tokens que o tools/contraste.py confere (WCAG 2.2), com o mínimo de cada um."""

from typing import NamedTuple


class Par(NamedTuple):
    """Um par de tokens a conferir: primeiro plano, fundo, mínimo e descrição."""

    fg: str
    bg: str
    minimo: float
    desc: str


# (primeiro plano, fundo, mínimo, descrição). 4,5:1 = texto; 3:1 = componente de interface (1.4.11).
PARES = [Par(*p) for p in (
    ("texto", "fundo", 4.5, "Texto principal sobre o fundo"),
    ("texto", "superficie", 4.5, "Texto principal sobre cartões e campos"),
    ("texto", "superficie-alt", 4.5, "Texto principal sobre superfícies alternativas"),
    ("texto", "selecionado", 4.5, "Texto sobre o item selecionado"),
    ("suave", "fundo", 4.5, "Texto secundário sobre o fundo"),
    ("suave", "superficie", 4.5, "Texto secundário sobre cartões e campos"),
    ("suave", "superficie-alt", 4.5, "Texto secundário sobre superfícies alternativas"),
    ("suave", "selecionado", 4.5, "Texto secundário sobre o item selecionado"),
    ("acento", "selecionado", 4.5, "Links e ações sobre o item selecionado"),
    ("acento", "fundo", 4.5, "Links e ações sobre o fundo"),
    ("acento", "superficie", 4.5, "Links e ações sobre cartões"),
    ("acento-texto", "acento-botao", 4.5, "Texto do botão principal"),
    ("acento-botao", "fundo", 3.0, "Botão principal contra o fundo"),
    ("acento-botao", "superficie", 3.0, "Botão principal contra cartões"),
    ("tempo-ativo", "fundo", 4.5, "Tempo em evidência (texto) sobre o fundo"),
    ("tempo-ativo", "superficie", 4.5, "Tempo em evidência (texto) sobre cartões"),
    ("tempo-sobre", "tempo-fundo", 4.5, "Texto sobre o bloco de tempo em evidência"),
    ("tempo-fundo", "tempo-trilha", 3.0, "Preenchimento do tempo sobre a trilha"),
    ("perigo", "fundo", 4.5, "Erro e ação destrutiva (texto) sobre o fundo"),
    ("perigo", "superficie", 4.5, "Erro e ação destrutiva (texto) sobre cartões"),
    ("sucesso", "fundo", 4.5, "Sucesso (texto) sobre o fundo"),
    ("sucesso", "superficie", 4.5, "Sucesso (texto) sobre cartões"),
    ("aviso", "fundo", 4.5, "Aviso (texto) sobre o fundo"),
    ("aviso", "superficie", 4.5, "Aviso (texto) sobre cartões"),
    ("info", "fundo", 4.5, "Informação (texto) sobre o fundo"),
    ("info", "superficie", 4.5, "Informação (texto) sobre cartões"),
    ("borda-controle", "fundo", 3.0, "Limite de controles sobre o fundo"),
    ("borda-controle", "superficie", 3.0, "Limite de controles sobre cartões"),
    ("foco", "fundo", 3.0, "Anel de foco sobre o fundo"),
    ("foco", "superficie", 3.0, "Anel de foco sobre cartões"),
    ("grafico-a", "superficie", 3.0, "Gráfico, série A sobre o cartão"),
    ("grafico-b", "superficie", 3.0, "Gráfico, série B sobre o cartão"),
    ("grafico-c", "superficie", 3.0, "Gráfico, série C sobre o cartão"),
    ("grafico-d", "superficie", 3.0, "Gráfico, série D sobre o cartão"),
)]
