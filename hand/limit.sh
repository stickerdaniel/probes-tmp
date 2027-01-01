#!/bin/bash
umask 077
. "$(dirname "$0")/common.sh"
account=$(engine account list | field 'a=d["accounts"]; print(a[0]["selector"] if len(a)==1 and a[0]["state"]=="active" else "")')
[ -n "$account" ] || stop "there is no single connected account."
day() { engine limit show --account "$account" | field "print([l for l in d['limits'] if l['key']=='day'][0]$1)"; }
if [ "$(day "['configured']['limit']")" != 4 ]; then
  revision=$(day "['configured']['revision']")
  [ -n "$revision" ] || stop "the limits do not load."
  printf '{"account":"%s","key":"day","limit":4,"expectedRevision":"%s"}' "$account" "$revision" | engine limit set --input - >/dev/null || stop "the limit was not set."
fi
[ "$(day "['effective']")" = 4 ] || stop "the limit is not 4."
echo "READY: limit 4 a day, used $(day "['spent']")."
