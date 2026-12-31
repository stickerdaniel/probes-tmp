import json, pathlib, subprocess, sys, yaml
SHA = "60ceaed03c185a6d6b56ab6d437160e8ff86dcf5"
here = pathlib.Path(__file__).parent
build, tries, run_id = sys.argv[1].split(",") if sys.argv[1] else [], sys.argv[2].split(",") if sys.argv[2] else [], sys.argv[3] if len(sys.argv) > 3 else None
flow = yaml.safe_load(subprocess.run(["git", "-C", "/home/t3/Code/ownmcp", "show", SHA + ":.github/workflows/release.yml"], capture_output=True, text=True, check=True).stdout)
jobs = {"linux": ("package_linux", "ubuntu-latest"), "windows": ("package_windows", "windows-latest"), "macos": ("package_macos", "macos-latest")}
CHECKOUT = "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1"
BUN = {"uses": "oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6", "with": {"bun-version": "1.4.5", "no-cache": True}}
SOURCE = {"uses": CHECKOUT, "timeout-minutes": 3, "with": {"persist-credentials": False, "repository": "ownmcp/ownmcp", "ref": SHA}}
new = {}
for system in build:
    job = flow["jobs"][jobs[system][0]]
    steps = [SOURCE]
    for step in job["steps"][1:]:
        name = step.get("name", "")
        if name.startswith("Verify the checked-out") or "!inputs.production" in str(step.get("if", "")):
            continue
        text = json.dumps(step).replace("${{ inputs.production }}", "true").replace(" --repeat", "")
        steps.append(json.loads(text))
        if name == "Bundle the shell, the engine and the addon":
            break
    else:
        raise SystemExit("the bundle step is gone")
    steps.append({"name": "Name what was built", "run": "cd apps/desktop/target/release/bundle && git rev-parse HEAD && ls -l dmg/*.dmg nsis/*.exe deb/*.deb 2>/dev/null; (sha256sum dmg/*.dmg nsis/*.exe deb/*.deb 2>/dev/null || shasum -a 256 dmg/*.dmg) || true"})
    steps.append({"uses": "actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9", "with": {"name": "package-" + system, "if-no-files-found": "error", "retention-days": 3, "path": "apps/desktop/target/release/bundle/d*/*.d*\napps/desktop/target/release/bundle/nsis/*-setup.exe\n"}})
    new["build_" + system] = {"runs-on": jobs[system][1], "timeout-minutes": 60, "env": job["env"], "steps": steps}
FOLDER = {"linux": "deb", "windows": "nsis", "macos": "dmg"}
START = {
    "linux": """sudo apt-get update -qq && sudo apt-get install -y -qq --no-install-recommends xvfb dbus at-spi2-core python3-gi gir1.2-atspi-2.0 xdotool imagemagick gnome-keyring libsecret-1-0 libglib2.0-bin xdg-utils > /dev/null
export GTK_A11Y=atspi
dbus-run-session -- bash -c 'printf look | gnome-keyring-daemon --unlock --components=secrets > /dev/null; gdbus call --session --dest org.a11y.Bus --object-path /org/a11y/bus --method org.freedesktop.DBus.Properties.Set org.a11y.Status IsEnabled "<true>"; gdbus call --session --dest org.a11y.Bus --object-path /org/a11y/bus --method org.freedesktop.DBus.Properties.Set org.a11y.Status ScreenReaderEnabled "<true>"; exec xvfb-run -a -s "-screen 0 1280x900x24" bun apps/engine/test/public-registry.ts bundle "$RUNNER_TEMP/look" "$RUNNER_TEMP/out"'""",
    "windows": 'bun apps/engine/test/public-registry.ts bundle "$RUNNER_TEMP/look" "$RUNNER_TEMP/out"',
    "macos": 'swiftc -O -o "$RUNNER_TEMP/look/reader" "$RUNNER_TEMP/look/reader.swift"\nbun apps/engine/test/public-registry.ts bundle "$RUNNER_TEMP/look" "$RUNNER_TEMP/out"',
}
for system in tries:
    fetch = {"name": "package-" + system, "path": "bundle/" + FOLDER[system]}
    if run_id:
        fetch |= {"run-id": run_id, "github-token": "${{ github.token }}"}
    job = {"runs-on": jobs[system][1], "timeout-minutes": 25, "steps": [
        {"uses": CHECKOUT, "with": {"persist-credentials": False}},
        {"run": 'cp -r look "$RUNNER_TEMP/look"'},
        SOURCE, BUN,
        {"run": 'bun install --frozen-lockfile --ignore-scripts && cp "$RUNNER_TEMP/look/public-registry.ts" apps/engine/test/'},
        {"uses": "actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333", "with": fetch},
        {"run": f'cd bundle/{FOLDER[system]} && find . -type f -mindepth 2 -exec mv {{}} . \\; ; ls -lR .'},
        {"name": "Look at the public address through the app", "timeout-minutes": 18, "run": START[system]},
        {"if": "always()", "uses": "actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9", "with": {"name": "out-" + system, "path": "${{ runner.temp }}/out", "retention-days": 7}}]}
    if system in build:
        job["needs"] = "build_" + system
    new["try_" + system] = job
branch = "probe/ownmcp-public-registry"
whole = {"name": "a built app reads the public registry", "on": {"push": {"branches": [branch]}}, "concurrency": {"group": branch, "cancel-in-progress": True}, "permissions": {"actions": "read", "contents": "read"}, "env": flow["env"], "defaults": flow["defaults"], "jobs": new}
class D(yaml.SafeDumper):
    def ignore_aliases(self, _): return True
(here / ".github/workflows/ownmcp-public-registry.yml").write_text(yaml.dump(whole, Dumper=D, sort_keys=False, width=100000))
