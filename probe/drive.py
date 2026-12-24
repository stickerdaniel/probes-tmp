import json, os, queue, signal, subprocess, sys, threading, time
import gi
from gi.repository import Gio, GLib
here = os.path.dirname(os.path.abspath(__file__))
app_path = sys.argv[1]
def reader(process):
    lines = queue.Queue()
    threading.Thread(target=lambda: [lines.put(line.strip()) for line in process.stdout], daemon=True).start()
    return lines
bus = subprocess.Popen(["python3", here + "/bus.py"], stdout=subprocess.PIPE, text=True)
said = reader(bus)
address = said.get(timeout=20).split(" ", 1)[1]
assert said.get(timeout=20) == "owned"
connection = Gio.DBusConnection.new_for_address_sync(address, Gio.DBusConnectionFlags.AUTHENTICATION_CLIENT | Gio.DBusConnectionFlags.MESSAGE_BUS_CONNECTION, None, None)
def children(node):
    try:
        return connection.call_sync(node[0], node[1], "org.a11y.atspi.Accessible", "GetChildren", None, None, 0, 3000).unpack()[0]
    except GLib.Error:
        return []
def page_is_reached():
    root = ("org.a11y.atspi.Registry", "/org/a11y/atspi/accessible/root")
    for application in children(root):
        waiting, seen = [application], 0
        while waiting and seen < 300:
            node = waiting.pop(); seen += 1
            for child in children(node):
                if child[0] != application[0] and children(child):
                    return True
                waiting.append(child)
    return False
def soon(check, seconds=10):
    end = time.time() + seconds
    while time.time() < end:
        if check():
            return True
        time.sleep(0.3)
    return False
log = open("/tmp/renewed.log", "w+")
app = subprocess.Popen([app_path], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=log, text=True)
lines = reader(app)
def loaded():
    try:
        while lines.get(timeout=15) != "loaded":
            pass
        return True
    except queue.Empty:
        return False
def step(name, check=None):
    time.sleep(3)
    code = app.poll()
    print("STEP", name, json.dumps({"code": code, "page reached": None if code is not None or check is None else soon(check)}), flush=True)
    return code is None
def renew():
    app.stdin.write("renew\n"); app.stdin.flush()
    return loaded()
alive = loaded() and step("healthy start", page_is_reached)
if alive:
    bus.send_signal(signal.SIGUSR1); said.get(timeout=10)
    alive = step("bus name ended") and (renew() or True) and step("new web process without the bus")
if alive:
    bus.send_signal(signal.SIGUSR2); said.get(timeout=10)
    alive = step("bus name is back", page_is_reached) and (renew() or True) and step("new web process with the bus back", page_is_reached)
if alive:
    app.stdin.write("quit\n"); app.stdin.flush(); app.wait(10)
else:
    app.poll() is None and app.kill()
log.seek(0)
print("STDERR", json.dumps([line.strip()[:220] for line in log if "ccessib" in line or "dbus" in line or "AT-SPI" in line or "CRITICAL" in line][:6]), flush=True)
bus.kill(); subprocess.run(["pkill", "-f", "at-spi2/accessibility.conf"])
