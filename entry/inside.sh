#!/bin/bash
set -o pipefail
image=$1 app=$2; shift 2
docker run --rm --init --network none --user person -e WEBKIT_DISABLE_DMABUF_RENDERER=1 \
  --tmpfs /tmp/.X11-unix:mode=1777 --tmpfs /run/dbus:uid=1001,gid=1001,mode=755 --tmpfs /run/user/1001:uid=1001,gid=1001,mode=700 \
  -v "$PWD/app:$PWD/app:ro" -v "$PWD/builds/$app/ownmcp:$PWD/app/apps/desktop/target/debug/ownmcp:ro" -v "$PWD/builds:/builds:ro" \
  -v "$PWD/probe/token:/probe:ro" -v "$PWD/probe/entry:/entry:ro" -v "$PWD/out:/tmp/out" -w /probe \
  "$image" timeout 240 ./login.sh dbus-run-session -- "$@" 2>&1 | grep -v dbus-daemon
