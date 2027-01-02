"""lite.py <faults.py> [--part i/n] -- <test command>   plant each fault, run the tests, restore. A fourth text goes to the end of the command."""
import pathlib, runpy, shlex, subprocess, sys

args = sys.argv[1:]
cut = args.index("--")
command, args = args[cut + 1 :], args[:cut]
faults = runpy.run_path(args[0])["F"]
part, parts = (int(n) for n in args[args.index("--part") + 1].split("/")) if "--part" in args else (1, 1)
line = command[0] if len(command) == 1 else shlex.join(command)
missed = []


def run(extra):
    try:
        done = subprocess.run(["bash", "-c", " ".join([line, *extra])], capture_output=True, text=True, timeout=600)
        return done.returncode, done.stdout + done.stderr
    except subprocess.TimeoutExpired:
        return "timeout", ""


names = list(faults)[part - 1 :: parts]
plain = {}
for name in names:
    changes = faults[name] if isinstance(faults[name], list) else [faults[name]]
    extra = [change[3] for change in changes if len(change) > 3]
    key = " ".join(extra)
    if key not in plain:
        plain[key] = run(extra)
        print(f"== without a fault, {key!r}: exit {plain[key][0]}", *plain[key][1].splitlines()[-8:], sep="\n   ", flush=True)
    before = {}
    try:
        for file, old, new, *_ in changes:
            path = pathlib.Path(file)
            text = path.read_text()
            before.setdefault(path, text)
            if text.count(old) != 1:
                raise ValueError(f"{file}: the old text stands there {text.count(old)} times")
            path.write_text(text.replace(old, new))
        code, out = run(extra)
        shown = [row for row in out.splitlines() if any(mark in row for mark in ("error:", "(fail)", "Expected", "Received", " pass", " fail", "^ +"))]
        red = code != 0 and plain[key][0] == 0
        print(f"== {'RED' if red else 'GREEN, missed'}: {name} (exit {code})", *shown[:25], sep="\n   ", flush=True)
        if not red:
            missed.append(name)
    except (ValueError, OSError) as error:
        print(f"== DOES NOT FIT: {name}: {error}", flush=True)
        missed.append(name)
    finally:
        for path, text in before.items():
            path.write_text(text)
print(f"{len(names) - len(missed)} of {len(names)} red. Missed: {missed}")
sys.exit(1 if missed else 0)
