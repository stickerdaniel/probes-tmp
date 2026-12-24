import collections, concurrent.futures, json, os, subprocess, sys, tempfile
here = os.path.dirname(os.path.abspath(__file__))
seconds, plan, *command = sys.argv[1:]
os.environ.setdefault("CORES", tempfile.mkdtemp(prefix="cores-"))
def start(case):
    runtime = tempfile.mkdtemp(prefix="runtime-")
    os.chmod(runtime, 0o700)
    config = ["--config-file=" + here + "/bare.conf"] if case == "none" else []
    done = subprocess.run(["dbus-run-session", *config, "--", "xvfb-run", "-a", "-s", "-screen 0 1280x1024x24 -noreset", "python3", here + "/inner.py", case, seconds, *command], env={**os.environ, "XDG_RUNTIME_DIR": runtime}, capture_output=True, text=True)
    line = next((line for line in done.stdout.splitlines() if line.startswith("START ")), None)
    return json.loads(line[6:]) if line else {"case": case, "code": "no start", "said": done.stderr.splitlines()[-3:], "bus": "", "last": []}
for part in plan.split(","):
    case, count = part.split(":")
    with concurrent.futures.ThreadPoolExecutor(3) as pool:
        results = list(pool.map(start, [case] * int(count)))
    print("CASE", case, dict(collections.Counter(str(result["code"]) for result in results)), flush=True)
    seen = set()
    for result in results:
        key = (str(result["code"]), json.dumps(result["said"][:1])[:60])
        if key not in seen:
            seen.add(key)
            print("  SAMPLE", json.dumps(result), flush=True)
