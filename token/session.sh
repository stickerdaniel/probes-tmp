#!/bin/bash
export XDG_RUNTIME_DIR=$(mktemp -d) HOME=${HOME:-/tmp/home} XDG_SESSION_TYPE=wayland XDG_CURRENT_DESKTOP=GNOME OUT=${OUT:-/tmp/out}
mkdir -p "$OUT" "$HOME/.local/share/gnome-shell/extensions"
cp -r extension "$HOME/.local/share/gnome-shell/extensions/look@probe"
gsettings set org.gnome.shell enabled-extensions "['look@probe']"
gsettings set org.gnome.shell disable-extension-version-validation true
gsettings set org.gnome.shell welcome-dialog-last-shown-version 999
gsettings set org.gnome.desktop.session idle-delay 0
export DBUS_SYSTEM_BUS_ADDRESS=$(dbus-daemon --session --fork --print-address=1 --nopidfile)
gnome-shell --version
gnome-shell --headless --virtual-monitor 1280x800 --wayland > "$OUT/shell.log" 2>&1 &
shell=$!
for _ in $(seq 300); do display=$(ls "$XDG_RUNTIME_DIR" | grep -E '^wayland-[0-9]+$' | head -1); [ -n "$display" ] && break; sleep 0.1; done
export WAYLAND_DISPLAY=$display
unset DISPLAY
echo "wayland $WAYLAND_DISPLAY"
"$@"
code=$?
kill $shell; wait $shell 2>/dev/null
echo "exit $code"; tail -25 "$OUT/shell.log"
exit $code
