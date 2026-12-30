#!/bin/bash
# harmless stand-in for a mail program: notes where it runs, shows a window for 6 s, counts keys
log=${PROBE_MAIL_LOG:-$HOME/probe-mail.log}
echo "DISPLAY=${DISPLAY:-absent} WAYLAND_DISPLAY=${WAYLAND_DISPLAY:-absent} started-by=$(ps -o comm= -p $PPID) $*" >> "$log"
timeout --foreground 6 xterm -T "MAIL HANDLER" -geometry 50x10+700+100 -e sh -c "stty raw -echo; while c=\$(dd bs=1 count=1 2>/dev/null) && [ -n \"\$c\" ]; do echo k >> '$log.keys'; done" 2>> "$log.err"
echo "window ended with $?" >> "$log.err"
[ "${1:-}" != activated-by-the-bus ]
