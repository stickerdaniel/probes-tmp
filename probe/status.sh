#!/bin/bash
set -u; bad=0
cd "$1"; mkdir -p apps/engine/test; cp /tmp/probe-source/probe/status.ts packages/mirror/test/status.ts; sed -i '' 's#../../../packages/mirror/credential.ts#../credential.ts#' packages/mirror/test/status.ts
cat > packages/mirror/test/two.ts <<'TS'
import { newDefaultKeychain, privateKeychain } from "./keychain.ts";
const [home = "", which] = Bun.argv.slice(2);
await (which === "second" ? newDefaultKeychain(home) : privateKeychain(home));
TS
for damage in none moved unreadable overwritten unlisted; do
  home=$(mktemp -d /tmp/ownmcp-status-XXXX); a="$home/Library/Keychains/ownmcp-test.keychain-db"; b="$home/Library/Keychains/ownmcp-other.keychain-db"
  bun packages/mirror/test/two.ts "$home" first; made=$(HOME=$home bun packages/mirror/test/keychain-child.ts '{}' create:a:1); case $made in *Found*) ;; *) echo "FAIL no key made: $made"; exit 1;; esac; bun packages/mirror/test/two.ts "$home" second
  case $damage in moved) mv "$a" "$a.whole";; unreadable) chmod 000 "$a";; overwritten) head -c 4096 /dev/zero | tr '\0' x > "$a";; unlisted) HOME=$home security list-keychains -d user -s "$b";; esac
  echo "## key in A, B is the default, A: $damage"; search=$(HOME=$home bun packages/mirror/test/status.ts); answer=$(HOME=$home bun packages/mirror/test/keychain-child.ts '{}' lookup:a); echo "$search"; echo "$answer"
  case "$damage $search $answer" in "none status of the search 0 "*Found*) echo "PASS $damage";; none*|*" search 0 "*|*Found*) echo "FAIL $damage"; bad=1;; *Missing*|*Unavailable*) echo "PASS $damage";; *) echo "FAIL $damage"; bad=1;; esac
done
exit $bad
