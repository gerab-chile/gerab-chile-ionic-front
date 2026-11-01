#!/bin/sh
# Cierra todo lo que levantan los comandos de desarrollo: servidores de Angular, Capacitor,
# emulador de Android, Gradle y simulador de iOS. Uso: npm run stop:all
cd "$(dirname "$0")/.." || exit 1

stop() { # stop <etiqueta> <patrón de pkill>
  if pgrep -f "$2" >/dev/null 2>&1; then
    pkill -f "$2" && echo "✔ $1 cerrado"
  else
    echo "· $1 no estaba corriendo"
  fi
}

for port in 4200 4300; do
  pids=$(lsof -ti "tcp:$port" -sTCP:LISTEN 2>/dev/null)
  if [ -n "$pids" ]; then
    kill $pids && echo "✔ Servidor en el puerto $port cerrado"
  else
    echo "· Puerto $port libre"
  fi
done

stop "Script de live reload" "scripts/mobile-live.mjs"
stop "Capacitor (cap run)" "cap run"
stop "Emulador de Android" "qemu-system"

if [ -x android/gradlew ] && pgrep -f GradleDaemon >/dev/null 2>&1; then
  (cd android && ./gradlew --stop >/dev/null 2>&1) && echo "✔ Gradle detenido"
else
  echo "· Gradle no estaba corriendo"
fi

if command -v xcrun >/dev/null 2>&1 && xcrun simctl list devices booted 2>/dev/null | grep -q Booted; then
  xcrun simctl shutdown all && echo "✔ Simulador de iOS apagado"
else
  echo "· Simulador de iOS no estaba encendido"
fi
pkill -x Simulator 2>/dev/null && echo "✔ App Simulator cerrada"

exit 0
