#!/bin/bash
# logs-macos.sh <start>: lines of the system log since start that name the scheme or a site, after a control line of our own
logger "ownmcp-probe-marker"; sleep 2
file=$(mktemp)
log show --start "$1" --info --debug --style compact > "$file" 2>/dev/null
echo "SYSTEM LOG macOS since $1: $(wc -l < "$file") lines read, control line found $(grep -c "ownmcp-probe-marker" "$file") times"
for word in ownmcp-no-program 127.0.0.1 example.invalid; do
  echo "SYSTEM LOG macOS $word: $(grep -ic -- "$word" "$file") lines"
  grep -i -- "$word" "$file" | cut -c1-300 | head -8 | sed 's/^/SYSTEM LOG LINE /'
done
rm -f "$file"
