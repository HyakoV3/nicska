#!/usr/bin/env bash
# Confere as permissões de um APK contra a lista permitida. Uso: tools/conferir-permissoes-apk.sh arquivo.apk (precisa do `aapt` no PATH).
# Usado pelo release (release.yml) e pelas PRs que mexem no Android (android-pr.yml): a lista fica num lugar só.
set -euo pipefail
apk="${1:?uso: conferir-permissoes-apk.sh arquivo.apk}"
# O app não pede rede: INTERNET fora (o release já falhava por isso). CAMERA e RECORD_AUDIO são do modo vídeo e da escuta; as de serviço em primeiro plano,
# do timer com a tela apagada; POST_NOTIFICATIONS, da notificação dele. Um plugin novo pode trazer uma permissão sem ninguém notar: qualquer uma fora desta
# lista falha (e a lista só cresce de propósito, junto com o AndroidManifest.xml). A `<applicationId>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` é do AndroidX.
permitidas=(
  android.permission.ACCESS_NOTIFICATION_POLICY
  android.permission.CAMERA
  android.permission.FOREGROUND_SERVICE
  android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK
  android.permission.FOREGROUND_SERVICE_MICROPHONE
  android.permission.MODIFY_AUDIO_SETTINGS
  android.permission.POST_NOTIFICATIONS
  android.permission.RECORD_AUDIO
  android.permission.VIBRATE
  android.permission.WAKE_LOCK
)
# `uses-permission-sdk-23` também conta, e `maxSdkVersion` vem depois do nome (o sed pega só o nome entre aspas)
permissoes=$(aapt dump permissions "$apk" | sed -n "s/^uses-permission[-a-z0-9]*: name='\([^']*\)'.*/\1/p") || permissoes=""
[ -n "$permissoes" ] || { echo "::error::não consegui ler as permissões do APK (o aapt não está no PATH ou falhou)"; exit 1; }
echo "$permissoes"
if grep -qx 'android.permission.INTERNET' <<<"$permissoes"; then echo "::error::o APK pede INTERNET"; exit 1; fi
fora=""
while IFS= read -r p; do
  case "$p" in *.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION) continue ;; esac
  achou=0
  for ok in "${permitidas[@]}"; do [ "$p" = "$ok" ] && achou=1 && break; done
  [ "$achou" = 1 ] || fora="$fora $p"
done <<<"$permissoes"
[ -z "$fora" ] || { echo "::error::permissão fora da lista permitida:$fora (se for de propósito, ponha em tools/conferir-permissoes-apk.sh)"; exit 1; }
echo "permissões ok"
