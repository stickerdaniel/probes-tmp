set -eu
sudo apt-get update -qq; sudo apt-get install -y -qq gnome-keyring libsecret-tools gir1.2-secret-1 python3-gi dbus-daemon > /dev/null
cat > /tmp/reader.py <<'PY'
import gi
gi.require_version("Secret", "1")
from gi.repository import Secret
schema = Secret.Schema.new("org.freedesktop.Secret.Generic", Secret.SchemaFlags.DONT_MATCH_NAME, {"application": Secret.SchemaAttributeType.STRING})
for name in ("ownmcp-probe", "ownmcp-absent"):
    print("read by python3:", name, Secret.password_lookup_sync(schema, {"application": name}, None))
PY
dbus-run-session -- bash -c 'echo -n probe | gnome-keyring-daemon --unlock --components=secrets > /dev/null; sleep 1; echo -n 00112233 | secret-tool store --label=probe application ownmcp-probe; echo "written by secret-tool"; /usr/bin/python3 /tmp/reader.py'
