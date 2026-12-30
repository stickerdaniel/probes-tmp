#!/bin/bash
export XDG_RUNTIME_DIR=/run/user/$(id -u) DBUS_SYSTEM_BUS_ADDRESS=unix:path=/run/dbus/system_bus_socket
dbus-daemon --session --fork --nopidfile --address="$DBUS_SYSTEM_BUS_ADDRESS"
coproc login { exec python3 /probe/login.py; }
read -r -t 20 -u "${login[0]}" said && [ "$said" = ready ] || { echo "no login manager"; exit 1; }
"$@"
