#!/bin/bash
# linux-variants.sh: every Linux variant of what a click sets off, one after the other
export PROBE_WIDTH=1280 COPIED=1 XDG_CURRENT_DESKTOP=GNOME PROBE_MAIL_LOG="$RUNNER_TEMP/mail.log"
[ -n "${XDG_RUNTIME_DIR:-}" ] && [ -w "$XDG_RUNTIME_DIR" ] || { export XDG_RUNTIME_DIR="$RUNNER_TEMP/runtime"; mkdir -p -m 700 "$XDG_RUNTIME_DIR"; }
mkdir -p ~/.cache/openbox
e=0
variant() {
  local name=$1 cells=$2; shift 2
  timeout 900 env VARIANT="$name" CELLS="$cells" "$@" xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bash "$REPO/.github/with-openbox.sh" bash "$PROBE_FILES/person-session.sh" 2>&1 | grep -v "WARNING \*\*\|^$\|pw.conf\|dbus-daemon\["
  [ "${PIPESTATUS[0]}" = 0 ] || { echo "variant $name ended with an error"; e=1; }
}
times() { for ((i = 0; i < $1; i++)); do printf '4:app:%s ' "$2"; done; }
keyring() {
  echo "#### keyring.ts: $1"
  (cd "$REPO" && OWNMCP_KEYRING_FIXTURE=1 timeout 400 dbus-run-session -- bun test --timeout 300000 ./packages/browser/test/keyring.ts 2>&1) || { echo "keyring.ts ended with an error: $1"; e=1; }
}
{ sudo apt-get update -q >/dev/null && sudo apt-get install -y -q --no-install-recommends xdg-desktop-portal xdg-desktop-portal-gtk >/dev/null && [ -x /usr/libexec/xdg-desktop-portal ] && [ -x /usr/libexec/xdg-desktop-portal-gtk ]; } || { echo "no portal on this runner, nothing measured"; exit 1; }
variant "portal" "$(times 10 file)$(times 3 blankfile)$(times 2 popupfile)$(times 2 open)$(times 2 save)$(times 2 directory)$(times 2 print)$(times 2 printload)$(times 1 mail)" PORTAL=1
variant "portal, interception on the first page" "4:app:file+intercept:10 $(times 3 blankfile+intercept)$(times 2 popupfile+intercept)$(times 2 open+intercept)$(times 2 save+intercept)$(times 2 directory+intercept)$(times 1 print+intercept)$(times 1 printload+intercept)" PORTAL=1
variant "portal, mail over the bus" "$(times 1 mail)" PORTAL=1 MAIL=activatable
variant "portal, Chrome without the bus, mail over the bus" "$(times 3 file)$(times 1 mail)" PORTAL=1 BUS=off MAIL=activatable
for program in true false; do mkdir -p "$RUNNER_TEMP/$program"; for name in xdg-email xdg-open; do ln -sfn "/bin/$program" "$RUNNER_TEMP/$program/$name"; done; done
python3 -I "$PROBE_FILES/no-wayland.py" "$REPO" path || e=1
variant "PATH folder with links to /bin/true" "$(times 3 file)$(times 1 mail)" PORTAL=1 MAIL=activatable PROBE_NOOP="$RUNNER_TEMP/true"
git -C "$REPO" checkout -q -- packages/browser/launch.ts || e=1
python3 -I "$PROBE_FILES/no-wayland.py" "$REPO" launch || e=1
variant "portal, Chrome without WAYLAND_DISPLAY" "$(times 1 mail)" PORTAL=1
variant "portal, Chrome without WAYLAND_DISPLAY, mail over the bus" "$(times 1 mail)" PORTAL=1 MAIL=activatable
git -C "$REPO" checkout -q -- packages/browser/launch.ts || e=1
echo "#### native parts for keyring.ts"
(cd "$REPO" && bun packages/sqlcipher/build.ts build && bun packages/icu/build.ts fetch && bun packages/icu/build.ts build && bash .github/apt-packages.sh install gnome-keyring) > "$RUNNER_TEMP/native.log" 2>&1 || { tail -30 "$RUNNER_TEMP/native.log"; e=1; }
command -v gnome-shell || { echo "no gnome-shell, keyring.ts not measured"; exit 1; }
keyring "as it stands, on the person's desktop"
python3 -I "$PROBE_FILES/no-wayland.py" "$REPO" keyring || e=1
keyring "on the private display, launch.ts as it stands"
python3 -I "$PROBE_FILES/no-wayland.py" "$REPO" launch || e=1
keyring "on the private display, Chrome without WAYLAND_DISPLAY"
git -C "$REPO" checkout -q -- packages/browser/launch.ts && python3 -I "$PROBE_FILES/no-wayland.py" "$REPO" path || e=1
export PROBE_NOOP="$RUNNER_TEMP/true"
keyring "on the private display, PATH folder with links to /bin/true"
exit $e
