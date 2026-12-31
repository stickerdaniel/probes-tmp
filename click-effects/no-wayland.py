"""no-wayland.py <repo> [keyring]: only in the copy of a job, Chrome on the private display starts without WAYLAND_DISPLAY"""
import sys
def change(name, pairs):
    path = sys.argv[1] + "/packages/browser/" + name
    text = open(path, encoding="utf-8").read()
    for old, new in pairs:
        assert text.count(old) == 1, (name, old, text.count(old))
        text = text.replace(old, new)
    open(path, "w", encoding="utf-8").write(text)
if "launch" in sys.argv[2:]:
    change("launch.ts", [
        ("const posix = (executable: string, args: ReadonlyArray<string>, environment: Readonly<Record<string, string>>) =>", "const posix = (executable: string, args: ReadonlyArray<string>, environment: Readonly<Record<string, string>>, extendEnv = true) =>"),
        ("      extendEnv: true,\n", "      extendEnv,\n"),
        ("{ ...environment, ...display }));", "{ ...Object.fromEntries(Object.entries(process.env).flatMap(([name, value]) => (name === \"WAYLAND_DISPLAY\" || value === undefined ? [] : [[name, value]]))), ...environment, ...display }, false));"),
    ])
if "path" in sys.argv[2:]:
    change("launch.ts", [("{ ...environment, ...display }));", "{ ...environment, ...display, ...(process.env[\"PROBE_NOOP\"] === undefined ? {} : { PATH: `${process.env[\"PROBE_NOOP\"]}:${process.env[\"PATH\"]}` }) }));")])
if "keyring" in sys.argv[2:]:
    change("test/keyring.ts", [("generation({ executable, layout,", "generation({ executable, layout, place: \"ownDesktop\",")])
print("changed in this copy:", " ".join(sys.argv[2:]))
