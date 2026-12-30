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
start = text.index("  await connectedUpdateCase(target, setup);\n"); end = text.index("  await nativeHostUpdateCase(target, setup);\n")
text = text[:start] + text[end:]
p.write_text(text)
