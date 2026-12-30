import re, sys, pathlib
base, head = map(pathlib.Path, sys.argv[1:3])
def read(folder):
    found = {}
    for file in sorted(folder.glob("*.txt")):
        zoom = ""
        for line in file.read_text(errors="replace").splitlines():
            m = re.match(r"^(?:(away|picture|control|split|hidden|field|text|plain)\s+)?([A-Za-z][\w.-]*)\s+(OPEN \d+ of \d+|masked|refused \S+|NO PICTURE \S+|NOTHING DRAWN|nothing drawn|PROBE FAILED|picture +\d+% areas \d+)", line) or re.match(r"^()([A-Za-z]\w*) .*\| (OPEN \d+ of \d+|masked|refused \S+|NOTHING DRAWN) at dpr", line)
            if line.startswith("## "): zoom = line[3:]
            if m and zoom: m = (m[0], m[1], f"{m[2]} at {zoom}", m[3])
            if m: found[f"{file.stem} {m[2]}"] = (m[3], re.sub(r".*?(structure (?:hides|masks) \d+).*", r"\1", line) if "structure" in line else "")
    return found
b, h = read(base), read(head)
print("pages", len(b), len(h))
lost, gone = 0, ("refused", "NO PICTURE")
for name in sorted(b.keys() | h.keys()):
    one, two = b.get(name, ("missing", "")), h.get(name, ("missing", ""))
    if one[0] != two[0]:
        print("CHANGED", name, "|", one[0], "->", two[0], "|", two[1] or one[1])
        if two[0].startswith(gone) and not one[0].startswith((*gone, "missing")): lost += 1
print("pages that lost their picture", lost)
for name, (verdict, hides) in sorted(h.items()):
    if verdict.startswith("OPEN") and not hides.endswith(" 0"): print("STILL OPEN", name, verdict, hides)
