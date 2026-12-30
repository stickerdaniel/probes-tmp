import json
import os
import subprocess
import sys
import time

import dbus

OUT = os.environ.get("OUT", "/tmp/out")
os.makedirs(OUT, exist_ok=True)
bus = dbus.SessionBus()


def until(what, read, within=12):
    end = time.time() + within
    last = None
    while time.time() < end:
        try:
            last = read()
            if last:
                return last
        except dbus.DBusException as error:
            last = error
        time.sleep(0.1)
    raise SystemExit(f"no {what} within {within} s: {last} {state_or_none()}")


def look():
    return dbus.Interface(bus.get_object("org.gnome.Shell", "/probe/Look"), "probe.Look")


def state():
    return json.loads(look().State())


def state_or_none():
    try:
        return state()
    except dbus.DBusException as error:
        return error


def picture(name):
    print("picture", name, bool(look().Picture(f"{OUT}/{name}.png")), flush=True)


class Hand:
    def __init__(self):
        face = "org.gnome.Mutter.RemoteDesktop"
        path = dbus.Interface(bus.get_object(face, "/org/gnome/Mutter/RemoteDesktop"), face).CreateSession()
        self.session = dbus.Interface(bus.get_object(face, path), f"{face}.Session")
        self.session.Start()

    def move(self, x, y):
        for _ in range(20):
            at = state()["pointer"]
            if abs(at["x"] - x) < 2 and abs(at["y"] - y) < 2:
                return
            self.session.NotifyPointerMotionRelative(float(x - at["x"]), float(y - at["y"]))
            time.sleep(0.05)
        raise SystemExit(f"the pointer stays at {state()['pointer']}, wanted {x} {y}")

    def click(self, x, y):
        self.move(x, y)
        self.session.NotifyPointerButton(272, True)
        time.sleep(0.05)
        self.session.NotifyPointerButton(272, False)

    def key(self, code):
        self.session.NotifyKeyboardKeycode(code, True)
        self.session.NotifyKeyboardKeycode(code, False)


class Program:
    def __init__(self, name, command, environment=None):
        self.name = name
        self.log = f"{OUT}/{name.replace(' ', '-')}.log"
        self.child = subprocess.Popen(command, stdin=subprocess.PIPE, stdout=open(self.log, "w"), stderr=subprocess.STDOUT, text=True, env={**os.environ, **(environment or {})})

    def say(self, line):
        self.child.stdin.write(line + "\n")
        self.child.stdin.flush()

    def said(self, words):
        return words in open(self.log).read()

    def end(self):
        self.child.kill()
        self.child.wait()


def settle(title, hidden):
    if hidden:
        until(f"hidden {title}", lambda: title not in state()["stack"])
    time.sleep(0.5)


def round_of(hand, program, title, notice, tell, hidden, name):
    until(f"window {title}", lambda: title in state()["stack"], 90)
    until(f"focus on {title}", lambda: state()["focus"] == title)
    if hidden:
        program.say("hide")
    settle(title, hidden)
    person = Program("person", [sys.executable, "window.py", "person", "person"])
    try:
        until("focus on the person's window", lambda: state()["focus"] == "person")
        time.sleep(0.5)
        hand.click(640, 500)
        hand.key(30)
        time.sleep(0.3)
        before = state()
        tell()
        until("banner", lambda: (state()["banner"] or {}).get("title") == notice)
        time.sleep(1)
        picture(f"{name}-1-banner")
        banner = state()["banner"]
        hand.click(int(banner["x"] + banner["width"] / 2), int(banner["y"] + banner["height"] / 2))
        time.sleep(4)
        after = state()
        picture(f"{name}-2-after")
        front = after["focus"] == title and after["stack"][-1] == title
        print(json.dumps({"round": name, "front": front, "before": before, "after": after}), flush=True)
        return front
    finally:
        person.end()


def start():
    until("shell", lambda: state(), 60)
    look().Desktop()
    until("start banner", lambda: state()["notifications"], 5) if os.environ.get("START_BANNER") else time.sleep(2)
    look().Desktop()
    until("desktop", lambda: not state()["overview"] and not state()["banner"])
    return Hand()


def control(hand, mode, hidden):
    name = f"{mode} {'hidden' if hidden else 'behind'}"
    program = Program(name, [sys.executable, "window.py", name, mode])
    try:
        time.sleep(1)
        program.say("show")
        return round_of(hand, program, name, f"Press {name}", lambda: program.say("tell"), hidden, name.replace(" ", "-"))
    finally:
        program.end()


if __name__ == "__main__":
    hand = start()
    rounds = {}
    for hidden in (False, True):
        for mode in ("token", "bare"):
            rounds[f"{mode} {'hidden' if hidden else 'behind'}"] = control(hand, mode, hidden)
    print("RESULT", json.dumps(rounds), flush=True)
