#!/bin/bash
# person-session.sh: runs CELLS in the person's session, with the portal when PORTAL=1, without the bus for Chrome when BUS=off
if [ -z "${INNER:-}" ]; then
  bash "$PROBE_FILES/mail-linux.sh" "${MAIL:-plain}" "$PROBE_FILES/mail-handler.sh"
  INNER=1 exec dbus-run-session -- bash "$0"
fi
echo "#### variant ${VARIANT:-} portal=${PORTAL:-0} mail=${MAIL:-plain} bus=${BUS:-on}"
if [ "${PORTAL:-0}" = 1 ]; then
  mkdir -p ~/.config/xdg-desktop-portal
  for f in portals.conf gnome-portals.conf; do printf '[preferred]\ndefault=gtk\n' > ~/.config/xdg-desktop-portal/$f; done
  for one in xdg-desktop-portal-gtk xdg-desktop-portal; do "${PORTAL_BIN:-/usr/libexec}/$one" & sleep 1; done
  for i in $(seq 1 40); do
    v=$(gdbus call --session --timeout 5 --dest org.freedesktop.portal.Desktop --object-path /org/freedesktop/portal/desktop --method org.freedesktop.DBus.Properties.Get org.freedesktop.portal.FileChooser version 2>&1) && break
    sleep 0.25
  done
  echo "portal FileChooser version: $v"
fi
rm -f "$PROBE_MAIL_LOG" "$PROBE_MAIL_LOG.keys"
xdg-open mailto:proof@example.invalid & sleep 5
echo "handler without Chrome: $(cat "$PROBE_MAIL_LOG" 2>&1)"; sleep 3
heard=$(mktemp); dbus-monitor --session "interface='org.freedesktop.portal.OpenURI'" "destination='org.probe.Mail'" > "$heard" 2>&1 & monitor=$!
[ "${BUS:-on}" = on ] || export DBUS_SESSION_BUS_ADDRESS=disabled:
WAYLAND_DISPLAY=wayland-of-the-person bash "$PROBE_FILES/cells.sh"; e=$?
kill $monitor
echo "calls on the bus: $(grep -c "interface=org.freedesktop.portal.OpenURI" "$heard") to the portal's OpenURI, $(grep -c "destination=org.probe.Mail" "$heard") to the mail program"
rm -f "$heard"
exit $e
