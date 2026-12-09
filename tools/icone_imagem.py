#!/usr/bin/env python3
"""As contas de imagem do ícone do app: recorte, círculo seguro, silhueta e remoção do alfa do iOS."""
from pathlib import Path

from PIL import Image

from icone_comum import abrir_rgba, centralizado, rente
from icone_svg import ErroIcone

ZONA_SEGURA = 66 / 108  # diâmetro do círculo seguro do ícone adaptativo, em fração da tela (o sistema recorta o resto)
MARGEM_SEGURA = 0.93  # o símbolo ocupa 93% do círculo seguro, não 100%: sobra folga contra o recorte
LIMIAR_CLARO = 0.35  # luminância (0 a 1) a partir da qual um pixel entra na silhueta monocromática


def recortar_quadrado(img: Image.Image, lado: int) -> Image.Image:
    """Recorta rente ao conteúdo (alfa), completa para quadrado, centralizado, e reduz para `lado`."""
    conteudo = rente(img, 8)
    if conteudo is None:
        raise ErroIcone("a imagem está vazia")
    return centralizado(conteudo, max(conteudo.size)).resize((lado, lado), Image.LANCZOS)


def raio_maximo(img: Image.Image) -> float:
    """Distância, em pixels, do ponto opaco mais afastado do centro da imagem."""
    alfa = img.getchannel("A").tobytes()
    w, h = img.size
    cx, cy = (w - 1) / 2, (h - 1) / 2
    return max(((i % w - cx) ** 2 + (i // w - cy) ** 2 for i, a in enumerate(alfa) if a > 8), default=0.0) ** 0.5


def primeiro_plano(simbolo: Image.Image, lado: int) -> Image.Image:
    """O símbolo centralizado numa tela `lado` x `lado`, reduzido para caber no círculo seguro do ícone adaptativo."""
    conteudo = rente(simbolo, 8)
    if conteudo is None:
        raise ErroIcone("o símbolo está vazio")
    # O recorte tem o centro da caixa do símbolo no meio: o ponto opaco mais afastado desse centro (no tamanho original, antes de reduzir)
    # dá o fator para ele caber no raio alvo. Medir só depois de colar numa tela menor cortaria o símbolo e erraria o fator.
    fator = lado * ZONA_SEGURA / 2 * MARGEM_SEGURA / raio_maximo(conteudo)  # raio alvo / raio atual
    novo = (max(1, round(conteudo.width * fator)), max(1, round(conteudo.height * fator)))
    return centralizado(conteudo.resize(novo, Image.LANCZOS), lado)


def silhueta(img: Image.Image) -> Image.Image:
    """Preto onde a imagem é CLARA e opaca (creme, dourado); transparente onde é escura (azul) ou vazia. Só o alfa importa no Android."""
    rgba = img.convert("RGBA")
    dados = bytearray()
    for r, g, b, a in zip(*(iter(rgba.tobytes()),) * 4):
        luz = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
        dados += bytes((0, 0, 0, a if luz > LIMIAR_CLARO else 0))
    return Image.frombytes("RGBA", rgba.size, bytes(dados))


def sem_alfa(pasta: Path, cor: str) -> int:
    """Regrava como RGB (sem canal alfa) todo PNG da pasta, compondo sobre `cor`. A App Store recusa ícone com canal alfa, mesmo que opaco,
    e o `tauri icon` grava os do iOS em RGBA. Devolve quantos arquivos foram regravados."""
    arquivos = sorted(pasta.glob("*.png")) if pasta.is_dir() else []
    if not arquivos:
        raise ErroIcone(f"não achei PNG em {pasta}: o tauri icon não gerou os ícones do iOS?")
    for p in arquivos:
        img = abrir_rgba(p)
        Image.alpha_composite(Image.new("RGBA", img.size, cor), img).convert("RGB").save(p, optimize=True)
    return len(arquivos)
