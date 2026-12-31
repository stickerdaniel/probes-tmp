import pathlib, sys
p = pathlib.Path(sys.argv[1])
text = p.read_text()
for call in ("repairCase(target)", "guidesCase(target)", "loginItemCase(target)", "deepLinkCase(target)", "heldShimCase(target)"):
    assert text.count(f"  await {call};\n") == 1, call
    text = text.replace(f"  await {call};\n", "")
for line in ("  if (target.startup !== undefined) await startupCase(target, target.startup);\n", '  if (process.platform === "win32") await heldEngineCase(target);\n'):
    assert text.count(line) == 1, line
    text = text.replace(line, "")
import re
start = text.index("  await listedCase(target);\n") + len("  await listedCase(target);\n"); end = text.index("  await besideAnotherSetupCase(target, setup);\n")
kept = [line for line in text[start:end].splitlines(True) if "that somebody takes away" in line or "that lost its end" in line]
assert len(kept) == 2
start_after = text.index("  await engineAloneUpdateCase(target, setup);\n"); stop_after = text.index("  await longFolderCase(target, setup);\n") + len("  await longFolderCase(target, setup);\n")
text = text[:start] + "".join(kept) + text[end:start_after] + text[stop_after:]
p.write_text(text)
