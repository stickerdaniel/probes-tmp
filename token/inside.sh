#!/bin/bash
set -o pipefail
seconds=$1; shift
docker run --rm --init --network none --user person --tmpfs /tmp/.X11-unix:mode=1777 --tmpfs /run/dbus:uid=1001,gid=1001,mode=755 --tmpfs /run/user/1001:uid=1001,gid=1001,mode=700 -v "$PWD/app:$PWD/app:ro" -v "$PWD/probe/token:/probe:ro" -v "$PWD/out/$RELEASE:/tmp/out" -w /probe "a2-token:$RELEASE" timeout "$seconds" ./login.sh dbus-run-session -- "$@" | grep -v dbus-daemon
