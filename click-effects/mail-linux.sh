#!/bin/bash
# mail-linux.sh <plain|activatable> <handler>: makes the stand-in the mail program of this user
apps=$HOME/.local/share/applications; services=$HOME/.local/share/dbus-1/services
mkdir -p "$apps" "$services" "$HOME/.config" || exit 1
bus=false; [ "$1" = activatable ] && bus=true
printf '[Desktop Entry]\nType=Application\nName=Probe Mail\nExec=%s %%u\nMimeType=x-scheme-handler/mailto;x-scheme-handler/tel;x-scheme-handler/ownmcp-probe;\nDBusActivatable=%s\nTerminal=false\n' "$2" "$bus" > "$apps/org.probe.Mail.desktop"
printf '[D-BUS Service]\nName=org.probe.Mail\nExec=%s activated-by-the-bus\n' "$2" > "$services/org.probe.Mail.service"
printf '[Default Applications]\nx-scheme-handler/mailto=org.probe.Mail.desktop\nx-scheme-handler/tel=org.probe.Mail.desktop\nx-scheme-handler/ownmcp-probe=org.probe.Mail.desktop\n' > "$HOME/.config/mimeapps.list"
update-desktop-database "$apps" 2>/dev/null
echo "mail program: $(xdg-mime query default x-scheme-handler/mailto), started over the bus: $bus"
