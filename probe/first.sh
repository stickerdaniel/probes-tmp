#!/bin/bash
set -u
[ "${GITHUB_ACTIONS:-}" = true ] || { echo "GitHub runners only"; exit 2; }
here=$(cd "$(dirname "$0")" && pwd)
out=$RUNNER_TEMP/results
work=$RUNNER_TEMP/work
mkdir -p "$out" "$work"
exec > >(tee "$out/log.txt") 2>&1

within() { perl -e 'alarm shift; exec @ARGV or exit 127' "$@"; }
title() { printf '\n## %s\n' "$*"; }
run() { printf '$ %s\n' "$*"; "$@"; local code=$?; echo "exit $code"; return $code; }

title "machine"
sw_vers; uname -m; echo "image $ImageOS $ImageVersion"; sysctl -n kern.hv_vmm_present hw.model
security default-keychain -d user
security show-keychain-info "$HOME/Library/Keychains/login.keychain-db"
codesign -d -r- /usr/bin/security; codesign -dvv /usr/bin/security 2>&1 | grep -E 'Identifier|CDHash='

title "build"
flags=(-Wno-deprecated-declarations -framework Security -framework CoreFoundation)
clang "${flags[@]}" -DBUILD='"N"' -o "$work/n" "$here/item.c"
clang "${flags[@]}" -DBUILD='"N+1"' -o "$work/n1" "$here/item.c"
clang "${flags[@]}" -DBUILD='"helper 1"' -o "$work/helper" "$here/item.c"
clang "${flags[@]}" -DBUILD='"helper 2"' -o "$work/helper2" "$here/item.c"
swiftc -o "$work/se-n" "$here/enclave.swift"
swiftc -DNEXT -o "$work/se-n1" "$here/enclave.swift"
for file in n n1 helper helper2 se-n se-n1; do codesign -f -s - "$work/$file" 2>/dev/null; echo "$file $(codesign -dvv "$work/$file" 2>&1 | grep -E '^CDHash=') $(codesign -d -r- "$work/$file" 2>&1 | grep designated)"; done

title "certificate that stays the same"
cat > "$work/cert.cnf" <<CNF
[req]
distinguished_name=dn
x509_extensions=ext
prompt=no
[dn]
CN=OwnMCP Probe Signing
[ext]
basicConstraints=critical,CA:false
keyUsage=critical,digitalSignature
extendedKeyUsage=critical,codeSigning
CNF
/usr/bin/openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -config "$work/cert.cnf" -keyout "$work/key.pem" -out "$work/cert.pem" 2>/dev/null
/usr/bin/openssl pkcs12 -export -inkey "$work/key.pem" -in "$work/cert.pem" -out "$work/cert.p12" -passout pass:probe
signing=$HOME/Library/Keychains/probe-signing.keychain-db
security create-keychain -p probe "$signing"; security unlock-keychain -p probe "$signing"; security set-keychain-settings "$signing"
security import "$work/cert.p12" -k "$signing" -P probe -T /usr/bin/codesign
security set-key-partition-list -S apple-tool:,apple: -s -k probe "$signing" > /dev/null
security list-keychains -d user -s "$signing" "$HOME/Library/Keychains/login.keychain-db"
hash=$(security find-identity "$signing" | sed -n 's/.*) \([0-9A-F]\{40\}\) .*/\1/p' | head -1); echo "identity $hash"
for file in n n1; do cp "$work/$file" "$work/cert-$file"; codesign -f -s "$hash" --keychain "$signing" -i dev.ownmcp.probe.engine "$work/cert-$file"; echo "cert-$file $(codesign -dvv "$work/cert-$file" 2>&1 | grep -E '^CDHash=|^TeamId' | tr '\n' ' ') $(codesign -d -r- "$work/cert-$file" 2>&1 | grep designated)"; done

use() {
  security create-keychain -p probe "$1"; security unlock-keychain -p probe "$1"; security set-keychain-settings "$1"
  security list-keychains -d user -s "$1"; security default-keychain -d user -s "$1"
  echo "default is $(security default-keychain -d user)"
}

cases() {
  title "$1: control, ad hoc signature, default access list"
  "$work/n" create own; "$work/n" read own; "$work/n1" read own
  title "$1: item open to every program"
  "$work/n" create-any open; "$work/n" read open; "$work/n1" read open
  title "$1: certificate that stays the same"
  "$work/cert-n" create cert; "$work/cert-n" read cert; "$work/cert-n1" read cert
  title "$1: helper with fixed bytes, called by N and N+1 from two folders"
  rm -rf "$work/app"; mkdir -p "$work/app/N/OwnMCP.app" "$work/app/N1/OwnMCP.app"
  cp "$work/helper" "$work/app/N/OwnMCP.app/ownmcp-key"
  "$work/app/N/OwnMCP.app/ownmcp-key" create helper; "$work/app/N/OwnMCP.app/ownmcp-key" read helper
  rm -rf "$work/app/N"; cp "$work/helper" "$work/app/N1/OwnMCP.app/ownmcp-key"
  "$work/app/N1/OwnMCP.app/ownmcp-key" read helper
  echo "control: helper with other bytes, then N+1 without the helper"
  "$work/helper2" read helper; "$work/n1" read helper
  title "$1: /usr/bin/security"
  key=00112233445566778899aabbccddeeff102132435465768798a9bacbdcedfe0f
  printf 'add-generic-password -s tool -a mirror/a/g1 -w %s\n' $key | within 20 /usr/bin/security -i; echo "add exit $?"
  [ "$(within 20 /usr/bin/security find-generic-password -s tool -a mirror/a/g1 -w)" = $key ]; echo "key matches: exit $?"
  printf 'add-generic-password -s tool -a mirror/a/g1 -w ffff\n' | within 20 /usr/bin/security -i; echo "second add exit $?"
  [ "$(within 20 /usr/bin/security find-generic-password -s tool -a mirror/a/g1 -w)" = $key ]; echo "first key still there: exit $?"
  within 20 /usr/bin/security find-generic-password -s absent -a mirror/a/g1 -w; echo "absent exit $?"
  echo "control: N+1 reads the item of the tool itself"
  "$work/n1" read tool
}

partitioned=$HOME/Library/Keychains/ownmcp-probe.keychain-db
use "$partitioned"
cases "keychain in ~/Library/Keychains"
security dump-keychain -a "$partitioned" > "$out/acl-partitioned.txt" 2>&1

title "locked keychain"
security lock-keychain "$partitioned"
"$work/n1" lock-state x; "$work/helper" read helper
within 8 /usr/bin/security find-generic-password -s tool -a mirror/a/g1 -w & sleep 5; screencapture -x "$out/locked-security.png"; wait $!; echo "security with a locked keychain exit $? (142 is the alarm after 8 s)"
sudo pkill -x SecurityAgent; security unlock-keychain -p probe "$partitioned"; "$work/helper" read helper

title "changed keychain password"
security set-keychain-password -o probe -p changed "$partitioned"; echo "exit $?"
security lock-keychain "$partitioned"; security unlock-keychain -p changed "$partitioned"
"$work/helper" read helper; within 20 /usr/bin/security find-generic-password -s tool -a mirror/a/g1 -w > /dev/null; echo "security exit $?"

title "restored file"
cp "$partitioned" "$out/restored.keychain-db"
"$work/helper" delete helper; "$work/helper" read helper
within 20 /usr/bin/security delete-generic-password -s tool -a mirror/a/g1 > /dev/null; echo "security delete exit $?"
within 20 /usr/bin/security find-generic-password -s tool -a mirror/a/g1 -w; echo "security after delete exit $?"
security delete-keychain "$partitioned"
cp "$out/restored.keychain-db" "$partitioned"; security list-keychains -d user -s "$partitioned"; security default-keychain -d user -s "$partitioned"; security unlock-keychain -p changed "$partitioned"
"$work/helper" read helper; within 20 /usr/bin/security find-generic-password -s tool -a mirror/a/g1 -w > /dev/null; echo "security exit $?"

title "data protection keychain"
"$work/n" data-protection dp
cp "$work/n" "$work/n-groups"; codesign -f -s - --entitlements "$here/groups.plist" "$work/n-groups"
"$work/n-groups" data-protection dp; echo "with the entitlement and an ad hoc signature: exit $?"

title "Secure Enclave"
"$work/se-n" create "$work/enclave.json"; "$work/se-n1" read "$work/enclave.json"; cat "$work/enclave.json" 2>/dev/null; echo

title "prompt for N+1"
"$work/n" create prompt-item
within 25 "$work/n1" read-ui prompt-item & asked=$!
sleep 10; screencapture -x "$out/prompt.png"; echo "screencapture exit $?"
ps -axo pid,comm | grep -i -E 'SecurityAgent|authorizationhost' | grep -v grep
sudo pkill -x SecurityAgent; wait $asked; echo "after the dialog ended: exit $?"

title "keychain outside ~/Library/Keychains"
use "$RUNNER_TEMP/elsewhere.keychain-db"
cases "keychain outside ~/Library/Keychains"
security dump-keychain -a "$RUNNER_TEMP/elsewhere.keychain-db" > "$out/acl-elsewhere.txt" 2>&1

cp "$work/helper" "$work/helper2" "$work/n1" "$out/"
sleep 1
exit 0
