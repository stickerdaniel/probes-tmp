#!/bin/bash
name=$1; shift
export GDK_BACKEND=x11 OUT=/tmp/out
unset WAYLAND_DISPLAY
config=$(mktemp -d)
mkdir -p "$config/glib-2.0/settings" "$OUT/$name"
printf '[org/gnome/desktop/interface]\nenable-hot-corners=false\n' > "$config/glib-2.0/settings/keyfile"
gnome-shell --version
XDG_CONFIG_HOME=$config GSETTINGS_BACKEND=keyfile XDG_SESSION_TYPE=x11 XDG_CURRENT_DESKTOP=GNOME gnome-shell --x11 --sm-disable > "$OUT/$name-shell.log" 2>&1 &
shell=$!
for _ in $(seq 60); do timeout 5 gdbus wait --session --timeout 1 org.gnome.Mutter.RemoteDesktop 2>/dev/null && break; kill -0 $shell || break; done
xprop -root _NET_SUPPORTING_WM_CHECK
dbus-monitor --session "interface='org.freedesktop.Notifications'" > "$OUT/$name-signals.log" 2>&1 &
(
  n=0
  while kill -0 $shell 2>/dev/null && [ $n -lt 80 ]; do
    n=$((n + 1))
    active=$(xprop -root _NET_ACTIVE_WINDOW | grep -o '0x[0-9a-f]*' | head -1)
    echo "$n $(date +%T.%N | cut -c1-12) active $(xprop -id "$active" WM_NAME WM_CLASS 2>/dev/null | cut -d= -f2 | tr '\n' ' ') stack $(for id in $(xprop -root _NET_CLIENT_LIST_STACKING | grep -o '0x[0-9a-f]*'); do xprop -id "$id" WM_NAME 2>/dev/null | cut -d= -f2; done | tr '\n' ' ')"
    import -window root "$OUT/$name/$(printf %02d $n).png"
    sleep 0.2
  done
) > "$OUT/$name-windows.log" 2>&1 &
"$@"
code=$?
echo "tokens $(grep -c member=ActivationToken "$OUT/$name-signals.log") presses $(grep -c member=ActionInvoked "$OUT/$name-signals.log") hints $(grep -c 'string "desktop-entry"' "$OUT/$name-signals.log")"
kill $shell
exit $code
