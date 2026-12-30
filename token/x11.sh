#!/bin/bash
name=$1; shift
export XDG_RUNTIME_DIR=$(mktemp -d) GDK_BACKEND=x11
unset WAYLAND_DISPLAY
desktop="$XDG_RUNTIME_DIR/desktop"
mkdir -p "$desktop/applications" "$desktop/glib-2.0/settings"
printf '[Desktop Entry]\nType=Application\nName=OwnMCP\nExec=true\n' > "$desktop/applications/ownmcp.desktop"
printf '[org/gnome/desktop/interface]\nenable-hot-corners=false\n' > "$desktop/glib-2.0/settings/keyfile"
log="$OUT/$name-shell.log"
XDG_DATA_HOME="$desktop" XDG_CONFIG_HOME="$desktop" GSETTINGS_BACKEND=keyfile XDG_SESSION_TYPE=x11 XDG_CURRENT_DESKTOP=GNOME gnome-shell --x11 --sm-disable > "$log" 2>&1 &
shell=$!
for _ in $(seq 60); do timeout 5 gdbus wait --session --timeout 1 org.gnome.Mutter.RemoteDesktop 2>/dev/null && break; kill -0 $shell || break; done
xprop -root _NET_SUPPORTING_WM_CHECK
dbus-monitor --session "interface='org.freedesktop.Notifications'" > "$OUT/$name-signals.log" 2>&1 &
mkdir -p "$OUT/$name"
(
  n=0
  while kill -0 $shell 2>/dev/null && [ $n -lt 80 ]; do
    n=$((n + 1))
    active=$(xprop -root _NET_ACTIVE_WINDOW | grep -o '0x[0-9a-f]*' | head -1)
    echo "$n $(date +%T.%N | cut -c1-12) active $active $(xprop -id "$active" WM_NAME 2>/dev/null) stack $(for id in $(xprop -root _NET_CLIENT_LIST_STACKING | grep -o '0x[0-9a-f]*'); do xprop -id "$id" WM_NAME 2>/dev/null | cut -d= -f2; done | tr '\n' ' ') pointer $(xdotool getmouselocation 2>/dev/null)"
    import -window root -resize 50% "$OUT/$name/$(printf %02d $n).png"
    sleep 0.3
  done
) > "$OUT/$name-windows.log" 2>&1 &
"$@"
code=$?
grep -A3 "member=ActivationToken\|member=ActionInvoked" "$OUT/$name-signals.log" | head -40
kill $shell
exit $code
