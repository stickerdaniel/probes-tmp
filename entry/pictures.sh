#!/bin/bash
name=$1; shift
mkdir -p "$OUT/$name"
gsettings set org.gnome.desktop.interface enable-hot-corners false
(
  n=0
  while [ $n -lt 60 ]; do
    n=$((n + 1))
    timeout 5 gdbus call --session --dest org.gnome.Shell --object-path /probe/Look --method probe.Look.Picture "$OUT/$name/$(printf %02d $n).png"
    sleep 0.2
  done
) > "$OUT/$name-pictures.log" 2>&1 &
"$@"
