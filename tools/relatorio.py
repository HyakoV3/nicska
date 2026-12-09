"""O fim comum dos verificadores de tools/ (traduções, movimento): lista os problemas e sai com código 1, ou dá o ok."""

import sys


def encerrar(problemas, mensagem_ok):
    """Sem problemas, imprime `mensagem_ok`; com problemas, lista um por linha e sai com código 1."""
    if not problemas:
        print(mensagem_ok)
        return
    print(f"\n{len(problemas)} problema(s):")
    print("".join(f"  - {p}\n" for p in problemas), end="")
    sys.exit(1)
