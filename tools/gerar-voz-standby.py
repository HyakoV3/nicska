#!/usr/bin/env python3
"""Gera a voz "STAND BY" de fliperama (I-03) com um sintetizador, sem gravar ninguém.

Uso:  python3 tools/gerar-voz-standby.py SAIDA/ [--texto "Stand by"] [--so A,B]

Precisa do `espeak-ng` (sintetizador de formantes: já soa robótico) e do `ffmpeg` no PATH. Sem espeak-ng instalado, aponte para ele com as variáveis
ESPEAK_NG (o binário), ESPEAK_DATA (a pasta espeak-ng-data) e, se for o caso, LD_LIBRARY_PATH.

Para cada variante gera `voz-standby-<id>.ogg` (Opus mono 48 kHz, o que o app toca) e um `.wav` igual (para o teste do detector). A receita do efeito:
voz sintética grave → taxa de amostragem baixa → 8 bits (bitcrusher) → realce nos médios → saturação → compressor → eco e reverberação (sob a voz) → limitador no fundo de escala.
`--sem-efeitos` gera a voz seca.
Nada aqui vem do jogo Metal Slug: é só o jeito de processar (voz digital de baixa qualidade e áspera) que dá a sensação de fliperama.
"""
import argparse
import os
import shutil
import subprocess
import sys
import tempfile
from itertools import filterfalse
from pathlib import Path
from typing import NamedTuple

sys.path.insert(0, str(Path(__file__).resolve().parent))
import efeitos_voz  # noqa: E402


class Variante(NamedTuple):
    voz: str  # voz do espeak
    tom: int  # 0-99
    vel: int  # palavras/min
    filtros: str  # cadeia de filtros do ffmpeg depois da síntese
    desc: str


VARIANTES = {
    "A": Variante("en-us+m3", 8, 105, "aresample=8000,acrusher=bits=8:mix=1:mode=lin:aa=0,highpass=f=140,lowpass=f=3400,equalizer=f=1000:t=q:w=1:g=6,asoftclip=type=tanh", "sargento: grave, 8 kHz, 8 bits"),
    "B": Variante("en-us+m7", 22, 120, "treble=g=9:f=3500,aresample=16000,acrusher=bits=6:mix=1:mode=lin:aa=0,highpass=f=160,lowpass=f=7000,equalizer=f=1800:t=q:w=1:g=5,equalizer=f=5500:t=q:w=1:g=6,asoftclip=type=tanh", "robô: mais agudo, 6 bits, mais sujo, com o SSS do começo"),
    "C": Variante("en-us+croak", 12, 100, "aresample=8000,acrusher=bits=7:mix=1:mode=lin:aa=0,highpass=f=300,lowpass=f=2800,equalizer=f=1400:t=q:w=1:g=7,asoftclip=type=tanh", "rádio: faixa estreita, rouco"),
}
DINAMICA = "volume=6dB,asoftclip=type=tanh,acompressor=threshold=-18dB:ratio=6:attack=3:release=60:makeup=4,aresample=48000"
CORTE = "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse"


def rodar(cmd: list[str], **kw) -> subprocess.CompletedProcess:
    """Roda o comando; se falhar, mostra o stderr dele (o capture_output o esconderia) e sai com o mesmo código."""
    try:
        return subprocess.run(cmd, check=True, capture_output=True, **kw)
    except subprocess.CalledProcessError as e:
        print(f"falhou ({e.returncode}): {' '.join(map(str, cmd))}\n{(e.stderr or b'').decode(errors='replace')}", file=sys.stderr)
        raise SystemExit(e.returncode) from e


class Lote(NamedTuple):
    """O que vale para todas as variantes: o texto, a pasta de saída, a pasta temporária das vozes cruas e se leva eco e reverberação."""

    texto: str
    saida: Path
    tmp: Path
    efeitos: bool

    def sintetizar(self, i: str) -> Path:
        """A voz crua da variante `i`, pelo espeak-ng; devolve o WAV."""
        espeak = os.environ.get("ESPEAK_NG") or shutil.which("espeak-ng")
        if not espeak:
            raise SystemExit("espeak-ng não encontrado: instale-o ou aponte ESPEAK_NG (ver o topo deste arquivo)")
        v, destino = VARIANTES[i], self.tmp / f"{i}.wav"
        cmd = [espeak, "-v", v.voz, "-p", str(v.tom), "-s", str(v.vel), "-w", str(destino), self.texto]
        if os.environ.get("ESPEAK_DATA"):
            cmd[1:1] = [f"--path={Path(os.environ['ESPEAK_DATA']).parent}"]
        rodar(cmd)
        return destino

    def processar(self, i: str, entrada: Path) -> Path:
        """Voz → efeito de fliperama → (eco e reverberação) → limitador → WAV e Opus. Sem efeitos, a voz fica seca, como na primeira rodada."""
        base = self.saida / f"voz-standby-{i}"
        cadeia, wav = f"{CORTE},{VARIANTES[i].filtros},{DINAMICA}", base.with_suffix(".wav")
        if self.efeitos:
            efeitos_voz.Efeito(cadeia).aplicar(entrada, wav)
        else:
            rodar(["ffmpeg", "-y", "-i", str(entrada), "-af", f"{cadeia},alimiter=limit=0.97", "-ac", "1", "-ar", "48000", str(wav)])
        rodar(["ffmpeg", "-y", "-i", str(wav), "-c:a", "libopus", "-b:a", "24k", "-application", "voip", str(base.with_suffix(".ogg"))])
        return base.with_suffix(".ogg")

    def gerar(self, ids: list[str]) -> None:
        for i in ids:
            ogg = self.processar(i, self.sintetizar(i))
            print(f"{i}: {VARIANTES[i].desc} -> {ogg}")


def variantes_pedidas(so: str | None) -> list[str]:
    """As variantes de `--so` (todas, sem ele); variante que não existe encerra o script."""
    ids = [i.strip().upper() for i in so.split(",")] if so else list(VARIANTES)
    desconhecida = next(filterfalse(VARIANTES.__contains__, ids), None)
    if desconhecida is not None:
        raise SystemExit(f"variante desconhecida: {desconhecida} (há {', '.join(VARIANTES)})")
    return ids


def principal(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("saida", type=Path)
    ap.add_argument("--texto", default="Stand by")
    ap.add_argument("--so", help="só estas variantes, separadas por vírgula (por exemplo A,C)")
    ap.add_argument("--sem-efeitos", action="store_true", help="voz seca, sem eco nem reverberação")
    a = ap.parse_args(argv)
    ids = variantes_pedidas(a.so)
    a.saida.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        Lote(a.texto, a.saida, Path(tmp), not a.sem_efeitos).gerar(ids)
    return 0


if __name__ == "__main__":
    sys.exit(principal())
