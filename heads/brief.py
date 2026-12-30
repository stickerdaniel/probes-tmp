import re, sys
for line in sys.stdin:
    line = re.sub(r"(structure (?:hides|masks) \d+).*", r"\1", line.rstrip("\n"))
    print(line[:330], flush=True)
