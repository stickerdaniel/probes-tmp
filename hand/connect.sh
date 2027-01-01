#!/bin/bash
umask 077
. "$(dirname "$0")/common.sh"
site=$(engine integration list | field 'i=d["integrations"]; print(i[0]["integration"] if len(i)==1 else "")')
[ -n "$site" ] || stop "there is no single integration."
[ "$(engine account list | field 'print(len(d["accounts"]))')" = 0 ] || stop "there is already an account."
part() { printf '%s' "$answer" | field "print(d.get('$1') or (d.get('error') or {}).get('_tag') or '')"; }
answer=$(engine account connect --integration "$site")
attempt=$(part attempt)
state=$(part state)
echo "A Chrome window opens. Sign in there. It closes by itself."
named=
until=$((SECONDS + 1800))
while [ "$SECONDS" -lt "$until" ]; do
  if [ -z "$named" ] && [ "$state" = waiting ]; then
    named=$(ps -axo pid=,command= | awk -v folder="user-data-dir=$data/" 'index($0, folder) && !index($0, "--type=") && index($0, "/MacOS/Google Chrome ") { print $1 }')
    [[ "$named" =~ ^[0-9]+$ ]] && echo "WINDOW: $named" || stop "there is no single Chrome for the sign-in."
  fi
  case "$state" in
    opening | waiting | checking) ;;
    connected) echo "READY: the account is connected."; exit 0 ;;
    *) stop "the sign-in ended with $state." ;;
  esac
  answer=$(engine account connect --form follow --attempt "$attempt" --state "$state")
  state=$(part state)
done
stop "no sign-in within 30 minutes. The window is still open."
