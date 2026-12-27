#!/usr/bin/env bash
# Делает Luma Launcher домашним экраном: кнопка «Домой» на пульте открывает его, службу кнопки добавляем к уже включённым.
# Для отката верните назначение HOME и отключите службу Luma в специальных возможностях ТВ.
set -e
ADB="${ADB:-/c/Android/sdk/platform-tools/adb.exe}"; DEV="${TV:-192.168.0.85:5555}"; A="$ADB -s $DEV shell"
SVC="ws.luma.launcher/ws.luma.launcher.HomeKeyService"
$A cmd package set-home-activity ws.luma.launcher/.MainActivity
cur=$($A settings get secure enabled_accessibility_services | tr -d '\r')
case "$cur" in *"$SVC"*) ;; null|"") $A settings put secure enabled_accessibility_services "$SVC" ;; *) $A settings put secure enabled_accessibility_services "$cur:$SVC" ;; esac
$A settings put secure accessibility_enabled 1
echo "home: $($A cmd role get-role-holders android.app.role.HOME | tr -d '\r')"
sleep 1
enabled=$($A settings get secure enabled_accessibility_services | tr -d '\r')
case ":$enabled:" in
  *":$SVC:"*|*":ws.luma.launcher/.HomeKeyService:"*) ;;
  *) echo 'Android не включил службу «Домой». Проверьте Luma Launcher в специальных возможностях телевизора.' >&2; exit 1 ;;
esac
if [ "$($A settings get secure accessibility_enabled | tr -d '\r')" != 1 ]; then
  echo 'Специальные возможности выключены. Проверьте настройки телевизора.' >&2
  exit 1
fi
echo 'Служба Luma включена. Проверьте кнопку «Домой» на пульте.'
