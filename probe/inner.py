import json, os, signal, subprocess, sys, tempfile
case, seconds, *command = sys.argv[1:]
env = dict(os.environ)
if case == "off":
    env["NO_AT_BRIDGE"] = "1"
if case == "stale":
    subprocess.run(["xprop", "-root", "-f", "AT_SPI_BUS", "8s", "-set", "AT_SPI_BUS", "unix:path=/tmp/a-bus-that-ended"], check=True)
address = lambda: subprocess.run(["gdbus", "call", "--session", "--dest", "org.a11y.Bus", "--object-path", "/org/a11y/bus", "--method", "org.a11y.Bus.GetAddress"], capture_output=True, text=True)
with tempfile.TemporaryDirectory(prefix="home-") as home:
    env.update(HOME=home, XDG_DATA_HOME=home + "/data", XDG_CONFIG_HOME=home + "/config", XDG_CACHE_HOME=home + "/cache", WEBKIT_DISABLE_DMABUF_RENDERER="1")
    with open(home + "/log", "w+") as log:
        app = subprocess.Popen(command, env=env, stdout=log, stderr=subprocess.STDOUT, cwd=os.environ["CORES"])
        try:
            code = app.wait(float(seconds))
        except subprocess.TimeoutExpired:
            code = "runs"
            app.send_signal(signal.SIGTERM)
            try:
                app.wait(5)
            except subprocess.TimeoutExpired:
                app.kill()
        log.seek(0)
        text = log.read()
bus = address()
print("START " + json.dumps({"case": case, "code": code, "pid": app.pid, "bus": (bus.stdout or bus.stderr).strip()[:110], "said": [line[:200] for line in text.splitlines() if "ccessib" in line or "a11y" in line or "AT-SPI" in line or "ended well" in line][:4], "last": text.splitlines()[-1:]}), flush=True)
