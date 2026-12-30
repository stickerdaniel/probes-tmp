sudo apt-get update -q >/dev/null
bash .github/chrome-stable.sh
bash .github/apt-packages.sh install gnome-keyring
export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
OWNMCP_KEYRING_FIXTURE=1 dbus-run-session -- bun test --timeout 300000 ./packages/browser/test/keyring.ts
