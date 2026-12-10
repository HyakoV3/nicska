#!/usr/bin/env bash
# A catraca do Tezcat no perfil strict: falha em qualquer FAIL ou WARN (--fail-on warn); o tezcat-baseline.json está vazio (dívida zerada): qualquer aviso falha a catraca.
# Roda no computador do responsável, onde o `tzt` está instalado (pipx install git+https://github.com/HyakoV3/tezcat.git); o repositório do Tezcat é
# privado, então isto não roda no CI.
#   tools/tezcat.sh                 confere: sai com erro se algo piorou (FAIL, WARN ou duplicação nova no código; os testes ficam fora da duplicação)
#   tools/tezcat.sh --tudo          relatório completo, sem a catraca: lista tudo (inclusive o que o baseline esconderia) e a duplicação, e nunca falha por aviso
#   tools/tezcat.sh --baseline      regrava o baseline, DEPOIS de pagar dívida: o arquivo só pode encolher (revise o diff); não use para aceitar um aviso novo
set -euo pipefail
cd "$(dirname "$0")/.."
command -v tzt >/dev/null || { echo "tzt não encontrado: pipx install git+https://github.com/HyakoV3/tezcat.git" >&2; exit 2; }
case "${1:-}" in
  --tudo) exec tzt . --profile strict --no-baseline --dup --dup-profile strict --summary ;;
  --baseline) exec tzt . --profile strict --baseline-write ;;
  "") exec tzt . --profile strict --dup --dup-profile strict --fail-on warn --summary ;;
  *) echo "uso: tools/tezcat.sh [--tudo | --baseline]" >&2; exit 2 ;;
esac
