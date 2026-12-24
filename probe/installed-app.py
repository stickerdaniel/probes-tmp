p = "apps/engine/src/launch.ts"
s = open(p, encoding="utf8").read()
old = "path.join(path.dirname(engine), shells[system])"
assert old in s
s = s.replace(old, 'path.join(process.env["LOCALAPPDATA"] ?? path.dirname(engine), "OwnMCP", shells[system])', 1)
open(p, "w", encoding="utf8", newline="\n").write(s)
