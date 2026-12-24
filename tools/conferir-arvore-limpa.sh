#!/usr/bin/env bash
# O vite.config.js grava no app o `git rev-parse --short HEAD` e acrescenta "+" se `git status --porcelain` não for vazio (Ajustes, Versão e estado).
# Rodado logo antes de cada compilação do release: se algo versionado (ou um arquivo novo) apareceu depois do checkout, o APK/AAB diria "commit+" sem o código do commit ter mudado.
# Falha mostrando o que sujou a árvore.
set -euo pipefail
sujo="$(git status --porcelain)"
if [ -n "$sujo" ]; then
  echo "::error::a árvore de trabalho não está limpa antes de compilar; o commit do app sairia com '+':"
  echo "$sujo"
  exit 1
fi
echo "árvore limpa: o commit do build sai sem '+'"
