import sys
folder, harness = "apps/engine/test/planted-folders.ts", "apps/engine/test/installed-assistants.ts"
def swap(path, old, new):
    text = open(path, encoding="utf-8").read()
    assert text.count(old) == 1, (path, old, text.count(old))
    open(path, "w", encoding="utf-8", newline="").write(text.replace(old, new))
if sys.argv[1] == "late":
    swap(folder, "`echo x> ${mark(\"codex\")}`", "`ping -n 3 127.0.0.1 >nul & echo x> ${mark(\"codex\")}`")
if sys.argv[1] == "rounds":
    swap(harness, "  await row(`control: Codex starts", "  for (let round = 0; round < 10; round += 1) await row(`control: Codex starts")
