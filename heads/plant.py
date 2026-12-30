import os, pathlib, re, runpy, shlex, subprocess, sys, time
root = pathlib.Path(__file__).parent
F = runpy.run_path(str(root / "faults.py"))["F"]
share, shares, check = int(sys.argv[1]), int(sys.argv[2]), len(sys.argv) > 3
red = green = odd = 0
began = time.monotonic()
for at, (name, given) in enumerate(F.items()):
    if at % shares != share: continue
    changes = given if isinstance(given, list) else [given]
    tests = next(change[3] for change in changes if len(change) > 3)
    kept = {file: pathlib.Path(file).read_text() for file, *_ in changes}
    wrong = None
    for file, old, new, *_ in changes:
        text = pathlib.Path(file).read_text()
        if text.count(old) != 1: wrong = f"{file} holds the text {text.count(old)} times"; break
        if not check: pathlib.Path(file).write_text(text.replace(old, new))
    if wrong or check:
        for file, text in kept.items(): pathlib.Path(file).write_text(text)
        if wrong: odd += 1; print("ODD  ", name, "|", wrong, flush=True)
        continue
    if time.monotonic() - began > float(os.environ.get("MOST", "6000")):
        verdict = "LEFT "
    else:
        ran = subprocess.run(["xvfb-run", "-a", "-s", "-screen 0 1280x1024x24 -noreset", "bun", "test", "--timeout", "120000", *shlex.split(tests)], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=900)
        fails, passes = (int((re.findall(rf"^ *(\d+) {word}$", ran.stdout, re.M) or ["0"])[-1]) for word in ("fail", "pass"))
        asserted = "expect(" in ran.stdout and "Received" in ran.stdout
        verdict = "RED  " if fails and asserted else "red  " if fails else "GREEN" if passes else "ODD  "
    for file, text in kept.items(): pathlib.Path(file).write_text(text)
    red += verdict.lower() == "red  "; green += verdict == "GREEN"; odd += verdict in ("ODD  ", "LEFT ")
    print(verdict, name, "|", f"{fails} fail {passes} pass" if verdict != "LEFT " else "no time", flush=True)
print(f"share {share}: {red} red, {green} green, {odd} not tried", flush=True)
sys.exit(1 if green or odd else 0)
