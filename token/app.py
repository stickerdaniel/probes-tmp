import json
import os
import subprocess
import sys
import tempfile
import time

import gi

gi.require_version("Atspi", "2.0")
from gi.repository import Atspi

from press import OUT, Program, picture, round_of, start, state, until

NOTICE = "You are signed out of R&D"


def app(name, binary, environment=None):
    home = tempfile.mkdtemp(prefix="home-")
    folders = {"HOME": home, "XDG_DATA_HOME": f"{home}/data", "XDG_CONFIG_HOME": f"{home}/config", "XDG_CACHE_HOME": f"{home}/cache"}
    return Program(name, [binary], {**folders, "OWNMCP_PROBE_MODE": "driver", "WEBKIT_DISABLE_DMABUF_RENDERER": "1", **(environment or {})})


def ready(program):
    until(f"page of {program.name}", lambda: program.said("shown /accounts"), 60)
    until(f"needs of {program.name}", lambda: program.said("accounts in need 0"), 60)


def press_on(hand, build, binary, hidden):
    name = f"{build}-{'hidden' if hidden else 'behind'}"
    program = app(name, binary)
    try:
        ready(program)
        return round_of(hand, program, "OwnMCP", NOTICE, lambda: program.say("need a1=Work"), hidden, name)
    finally:
        program.end()


def texts(node, found, depth=0):
    if node is None or depth > 40 or len(found) > 400:
        return found
    try:
        found.append((node.get_role_name(), node.get_name()))
        for index in range(node.get_child_count()):
            texts(node.get_child_at_index(index), found, depth + 1)
    except Exception as error:
        found.append(("error", str(error)))
    return found


def page_read():
    desktop = Atspi.get_desktop(0)
    seen = []
    for index in range(desktop.get_child_count()):
        child = desktop.get_child_at_index(index)
        if child is not None and "ownmcp" in (child.get_name() or "").lower():
            texts(child, seen)
    return [entry for entry in seen if entry[1]]


def reader(binary, name):
    subprocess.run(["gdbus", "call", "--session", "--dest", "org.a11y.Bus", "--object-path", "/org/a11y/bus", "--method", "org.freedesktop.DBus.Properties.Set", "org.a11y.Status", "ScreenReaderEnabled", "<true>"], check=False)
    program = app(name, binary)
    try:
        ready(program)
        seen = until("page text for a screen reader", lambda: [entry for entry in page_read() if "document" in entry[0] or "heading" in entry[0]] and page_read(), 20)
        print("READ", name, json.dumps(seen)[:3000], flush=True)
        return any(role.startswith("heading") for role, _ in seen)
    except SystemExit as error:
        print("READ", name, error, json.dumps(page_read())[:2000], flush=True)
        return False
    finally:
        program.end()


def stale(binary, name, environment):
    program = app(name, binary, {"AT_SPI_BUS_ADDRESS": "unix:path=/nonexistent", **environment})
    try:
        ready(program)
        time.sleep(5)
        used = program.said("connect to accessibility bus")
        print("OLD", name, "used", used, "alive", program.child.poll() is None, "log", [line for line in open(program.log).read().split("\n") if "bus" in line.lower()], flush=True)
        return used and program.child.poll() is None
    finally:
        program.end()


if __name__ == "__main__":
    part, builds = sys.argv[1], dict(pair.split("=", 1) for pair in sys.argv[2:])
    results = {}

    def note(name, run):
        try:
            results[name] = run()
        except SystemExit as error:
            results[name] = f"failed: {error}"[:600]
        print("ONE", name, results[name], flush=True)

    if part == "press":
        hand = start()
        for hidden in (False, True):
            for build, binary in builds.items():
                note(f"{build} {'hidden' if hidden else 'behind'}", lambda: press_on(hand, build, binary, hidden))
    else:
        binary = builds["after"]
        if part == "wayland":
            start()
            note("wayland, old address", lambda: stale(binary, "wayland-old-address", {"WAYLAND_DEBUG": "0"}))
            note("wayland, reader", lambda: reader(binary, "wayland-reader"))
        else:
            note("x11, old address", lambda: stale(binary, "x11-old-address", {}))
            subprocess.run(["gdbus", "call", "--session", "--dest", "org.a11y.Bus", "--object-path", "/org/a11y/bus", "--method", "org.a11y.Bus.GetAddress"], check=True)
            time.sleep(1)
            screen = lambda: print("SCREEN", subprocess.run(["xprop", "-root", "AT_SPI_BUS"], capture_output=True, text=True).stdout.strip(), flush=True)
            screen()
            subprocess.run(["xprop", "-root", "-f", "AT_SPI_BUS", "8s", "-set", "AT_SPI_BUS", "unix:path=/nonexistent"], check=True)
            screen()
            note("x11, old address on the screen", lambda: stale(binary, "x11-old-screen", {"AT_SPI_BUS_ADDRESS": ""}))
            screen()
            subprocess.run(["xprop", "-root", "-remove", "AT_SPI_BUS"], check=True)
            note("x11, reader", lambda: reader(binary, "x11-reader"))
    print("RESULT", json.dumps(results), flush=True)
    wanted = {name: name != "before behind" for name in results}
    sys.exit(0 if results == wanted else 1)
