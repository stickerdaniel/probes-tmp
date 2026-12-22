"""usage: record.py <checkout>  adds raw records to the log of a probe run"""
import sys
from pathlib import Path
W = Path(sys.argv[1])
def plant(name, pairs):
    file = W / name
    text = file.read_bytes().decode().replace('\r\n', '\n')
    for a, b in pairs:
        assert text.count(a) == 1, (name, text.count(a), a)
        text = text.replace(a, b)
    file.write_bytes(text.encode())
plant('apps/engine/test/browsers.ts', [
    ('        lists.push(', '        console.log("RECORD holders", Date.now(), JSON.stringify(holders.map(({ pid, name, args }) => ({ pid, name, type: args?.find((arg) => arg.startsWith("--type=")) ?? "main" }))));\n        lists.push('),
    ('          await releaseSoon();\n', '          await releaseSoon();\n          console.log("RECORD file released", Date.now());\n'),
])
plant('packages/browser/supervisor.ts', [
    ('    if (keepsSignIn) yield* removeSessions(layout);\n', '    if (keepsSignIn) {\n      console.log("RECORD removal began", Date.now());\n      yield* Effect.tapError(removeSessions(layout), () => Effect.sync(() => console.log("RECORD removal gave up", Date.now())));\n      console.log("RECORD removal done", Date.now());\n    }\n'),
])
