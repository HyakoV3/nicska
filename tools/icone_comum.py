"""Recortes de imagem comuns aos geradores de ícone do app (tools/gerar-icone-do-app.py e tools/gerar-icone-do-app-png.py). Precisa do Pillow."""
from pathlib import Path

from PIL import Image


def abrir_rgba(caminho: Path) -> Image.Image:
    """A imagem do arquivo em RGBA, já carregada (o arquivo fica fechado)."""
    with Image.open(caminho) as aberta:
        return aberta.convert("RGBA")


def rente(img: Image.Image, limiar: int) -> Image.Image | None:
    """O recorte rente ao conteúdo (alfa acima de `limiar`); None se a imagem está vazia."""
    caixa = img.getchannel("A").point(lambda v: 255 if v > limiar else 0).getbbox()
    return None if caixa is None else img.crop(caixa)


def centralizado(img: Image.Image, lado: int) -> Image.Image:
    """`img` colada (sem máscara) no meio de uma tela transparente `lado` x `lado`."""
    tela = Image.new("RGBA", (lado, lado), (0, 0, 0, 0))
    tela.paste(img, ((lado - img.width) // 2, (lado - img.height) // 2))
    return tela
