import json, pathlib, shlex, subprocess, sys, threading, time
from screen import Screen

folder = pathlib.Path("round-pictures"); folder.mkdir(exist_ok=True)
frames = pathlib.Path("frames"); frames.mkdir(exist_ok=True)
times = open('round-frame-times.txt', 'w')
SSH = ["sshpass", "-p", "round", "ssh", "-q", "-p", "2222", "-o", "StrictHostKeyChecking=no", "-o", "UserKnownHostsFile=/dev/null", "-o", "ConnectTimeout=5", "round@127.0.0.1"]
desktop = sys.argv[1]
log = open(f"round-{desktop}.txt", "w")

def note(*words):
    line = f"{time.strftime('%H:%M:%S')} " + " ".join(str(word) for word in words)
    print(line, flush=True); print(line, file=log, flush=True)

def inside(command, limit=60, quiet=False):
    try:
        ran = subprocess.run([*SSH, command], capture_output=True, text=True, timeout=limit)
        out, code = (ran.stdout + ran.stderr).strip(), ran.returncode
    except subprocess.TimeoutExpired as error:
        out, code = f"no end after {limit} s {error.stdout or ''}", 124
    if not quiet:
        note(f"$ {command[:160]} -> {code}\n{out[-1800:]}")
    return code, out

SESSION = 'export XDG_RUNTIME_DIR=/run/user/$(id -u) DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/$(id -u)/bus; '

class Film(Screen):
    def __init__(self, path):
        self.lock = threading.RLock(); super().__init__(path); self.count = 0; self.on = True
        threading.Thread(target=self.film, daemon=True).start()
    def ask(self, name, **words):
        with self.lock:
            return super().ask(name, **words)
    def film(self):
        while self.on:
            try:
                self.ask("screendump", filename=str((frames / f"{desktop}-{self.count:05d}.ppm").resolve())); print(self.count, time.strftime('%H:%M:%S'), f'{time.time():.2f}', file=times, flush=True); self.count += 1
            except Exception as error:
                note("film ends", repr(error)); return
            if self.count % 20 == 0:
                subprocess.run(["mogrify", "-resize", "1280x", "-format", "jpg", *map(str, sorted(frames.glob("*.ppm"))[:-1])]); [p.unlink() for p in sorted(frames.glob("*.ppm"))[:-1]]
            time.sleep(0.25)
    def click(self, x, y):
        self.ask("input-send-event", events=[{"type": "abs", "data": {"axis": axis, "value": int(value * 32767 / size)}} for axis, value, size in (("x", x, 1280), ("y", y, 800))])
        time.sleep(0.4)
        for down in (True, False):
            self.ask("input-send-event", events=[{"type": "btn", "data": {"button": "left", "down": down}}]); time.sleep(0.1)

screen = Film("qmp.sock")
number = 0
def picture(name):
    global number
    number += 1
    screen.picture(folder / f"{desktop}-{number:02d}-{name}")

def until(what, holds, limit=60):
    end = time.monotonic() + limit
    while time.monotonic() < end:
        if holds():
            note("ok", what); return True
        time.sleep(1)
    note("NOT", what, f"within {limit} s"); return False

X = 'export $(systemctl --user show-environment | grep -E "^(DISPLAY|XAUTHORITY)="); '
def mapped():
    return "IsViewable" in inside(SESSION + X + """id=$(xwininfo -root -tree | grep -E '"OwnMCP".* [0-9]{3,}x[0-9]{3,}' | head -1 | grep -o '0x[0-9a-f]*' | head -1); xwininfo -id "$id" | grep 'Map State'""", 10, True)[1]
def in_front():
    return '"OwnMCP"' in inside(f"{SESSION}{X}xprop -id $(xprop -root _NET_ACTIVE_WINDOW | grep -o '0x[0-9a-f]*' | head -1) WM_NAME", 10, True)[1]
def on_top():
    top = inside(SESSION + X + """for id in $(xprop -root _NET_CLIENT_LIST_STACKING | grep -o '0x[0-9a-f]*'); do xprop -id "$id" _NET_WM_WINDOW_TYPE | grep -q -E 'DOCK|NOTIFICATION|DESKTOP' || xprop -id "$id" WM_NAME; done | tail -1""", 10, True)[1]
    return '"OwnMCP"' in top
def signs_out(case):
    before = time.time()
    cli("tool call --tool whoami --fresh true" + (f" --account {account}" if account else ""), {})
    note(f"signed out, {case}: call from {before:.2f} to {time.time():.2f}")
missed = []

def cli(words, body=None, limit=90):
    fed = f"echo {shlex.quote(json.dumps(body))} | " if body is not None else ""
    code, out = inside(f"{SESSION}{fed}/usr/bin/ownmcp {words} --json{' --input -' if body is not None else ''}", limit)
    return code, out

until("ssh", lambda: inside("true", 10, True)[0] == 0, 180)
inside("cd given && sudo apt-get install -y ./ownmcp.deb 2>&1 | tail -4; dpkg-query -W ownmcp own-mcp 2>/dev/null; which ownmcp ownmcp-desktop", 240)
inside("ls /usr/libexec/gdm* /usr/share/xsessions /usr/share/wayland-sessions 2>&1")
def restart():
    _, before = inside("cat /proc/sys/kernel/random/boot_id", 10, True)
    inside("sudo systemctl reboot", 15, True)
    until("the restart", lambda: (lambda ran: ran[0] == 0 and ran[1] != before)(inside("cat /proc/sys/kernel/random/boot_id", 10, True)), 180)
    time.sleep(15)

greeter = "gdm"
if desktop == "xfce":
    inside("sudo apt-get update -qq; sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq xserver-xorg x11-utils dbus-bin 2>&1 | tail -3; which X Xorg", 300)
    inside("printf '[Seat:*]\\nuser-session=xfce\\n' | sudo tee /etc/lightdm/lightdm.conf; echo /usr/sbin/lightdm | sudo tee /etc/X11/default-display-manager; sudo ln -sf /usr/lib/systemd/system/lightdm.service /etc/systemd/system/display-manager.service; which Xorg lightdm-gtk-greeter; dpkg-query -W 'xserver-xorg*' | head -5")
    restart()
    if not until("lightdm runs", lambda: inside("systemctl is-active lightdm", 10, True)[1] == "active", 30):
        inside("systemctl status lightdm --no-pager -l | tail -20; sudo journalctl -b -u lightdm --no-pager | tail -30; sudo tail -n 40 /var/log/lightdm/lightdm.log")
        inside("echo /usr/sbin/gdm3 | sudo tee /etc/X11/default-display-manager; sudo ln -sf /usr/lib/systemd/system/gdm.service /etc/systemd/system/display-manager.service; printf '[User]\\nSession=xfce\\nXSession=xfce\\nSystemAccount=false\\n' | sudo tee /var/lib/AccountsService/users/round")
        restart()
    else:
        greeter = "lightdm"
time.sleep(12)
picture("login-screen")
if greeter == "gdm":
    screen.press("ret")
else:
    screen.type("round\n")
time.sleep(4)
picture("asked-for-the-password")
screen.type("round\n")
if not until("a session of the user on the seat", lambda: "seat0" in inside("loginctl list-sessions --no-legend | grep round", 10, True)[1], 60):
    picture("no-session"); inside("sudo tail -n 40 /var/log/lightdm/lightdm.log; sudo journalctl -b --no-pager | grep -i -E 'pam|lightdm|gdm' | tail -30"); sys.exit(1)
time.sleep(20)
inside("for s in $(loginctl list-sessions --no-legend | awk '{print $1}'); do loginctl show-session $s -p Name -p Type -p Desktop -p Service -p State | tr '\\n' ' '; echo; done")
picture("desktop")
inside(f"{SESSION}systemctl --user show-environment | grep -E 'DISPLAY|XDG_CURRENT|XDG_SESSION'")
inside(f"{SESSION}busctl --user list | grep -i -E 'Notifications|a11y'")
inside("pgrep -a gnome-initial; pkill gnome-initial")
inside(f"{SESSION}gsettings set org.gnome.desktop.interface toolkit-accessibility true; systemd-run --user --unit=reader -q orca --replace --debug-file=/tmp/orca.log; sleep 8; systemctl --user is-active reader; ls -la /tmp/orca.log")
inside(f"{SESSION}systemd-run --user -q --unit=registry python3 -m http.server 31812 --bind 127.0.0.1 -d /home/round/given/registry/first; systemd-run --user -q --unit=site /home/round/given/bun /home/round/given/site.js; sleep 3; curl -s -o /dev/null -w '%{{http_code}} ' http://127.0.0.1:8787/ http://127.0.0.1:31812/metadata/timestamp.json")
if desktop == "gnome":
    screen.press("meta_l"); time.sleep(3)
else:
    screen.press("alt", "f2"); time.sleep(3)
screen.type("OwnMCP" if desktop == "gnome" else "ownmcp-desktop"); time.sleep(3)
picture("open-the-app")
screen.press("ret")
runs = until("the app runs", lambda: inside("pgrep -x ownmcp-desktop", 10, True)[0] == 0, 40)
seen = f"{SESSION}journalctl --user -b --no-pager -o cat | grep -q '^window visible'" if desktop == "gnome" else f"{SESSION}export $(systemctl --user show-environment | grep -E '^(DISPLAY|XAUTHORITY)='); xwininfo -root -tree | grep -E '\"OwnMCP\".* [0-9]{{3,}}x[0-9]{{3,}}'"
shown = runs and until("a window of the app", lambda: inside(seen, 10, True)[0] == 0, 40)
time.sleep(12)
picture("app")
inside(seen)
if not shown:
    inside(f"{SESSION}export $(systemctl --user show-environment | grep -E '^(DISPLAY|XAUTHORITY)='); xwininfo -root -tree | head -60; journalctl --user -b --no-pager | tail -40"); sys.exit(1)
for _ in range(8):
    screen.press("tab"); time.sleep(1.2)
picture("app-after-tab")
inside("grep -a -E 'SPEECH OUTPUT|SPEECH: Speaking|Speak' /tmp/orca.log | tail -40")
inside("grep -a -c '' /tmp/orca.log; grep -a -i ownmcp /tmp/orca.log | tail -5")
if desktop == "xfce":
    inside(f"{SESSION}systemd-run --user -q --unit=signals dbus-monitor --session \"interface='org.freedesktop.Notifications'\"; sleep 1; systemctl --user is-active signals")
cli("integration refresh")
code, started = cli("account connect", {"form": "start", "integration": "fixture-site"})
time.sleep(12)
picture("sign-in-window")
screen.press("ret"); time.sleep(4)
picture("signed-in-at-the-site")
try:
    attempt = json.loads(started.splitlines()[-1]); attempt = attempt.get("attempt") or attempt.get("id")
except Exception as error:
    attempt = None; note("no attempt", repr(error))
    inside("journalctl --user -b --no-pager | tail -30; ls -la /usr/lib/ownmcp")
for state in ("opening", "waiting", "checking", "checking"):
    _, out = cli("account connect", {"form": "follow", "attempt": attempt, "state": state}, 40)
    if '"connected"' in out:
        break
    if '"close_window"' in out:
        screen.press("ctrl", "w"); time.sleep(2)
picture("connected")
code, out = cli("account list")
try:
    listed = json.loads(out.splitlines()[-1]); account = next(entry["selector"] for entry in listed["accounts"])
except Exception as error:
    account = None; note("no account", repr(error))
cli("tool call --tool whoami" + (f" --account {account}" if account else ""), {})
for case in ("behind", "hidden"):
    if case == "hidden":
        inside(f"{SESSION}systemctl --user stop other-behind; pkill -x nautilus; thunar -q; pkill -x -i thunar; sleep 3; systemd-run --user -q --unit=again /usr/bin/ownmcp-desktop; sleep 5")
        picture("hidden-shown-again")
        screen.click(1269, 38) if desktop == "xfce" else screen.press("alt", "f4")
        time.sleep(4)
        if desktop == "xfce" and not until("the window of the app is closed", lambda: not mapped(), 10):
            missed.append("the window of the app did not close")
        inside("pgrep -a -x ownmcp-desktop")
    else:
        inside(f"{SESSION}systemd-run --user -q --unit=other-{case} {'nautilus --new-window' if desktop == 'gnome' else 'thunar'} /home/round")
        time.sleep(6)
        screen.press("meta_l", "up"); time.sleep(2)
    picture(f"{case}-before")
    inside(f"{SESSION}systemctl --user restart site; sleep 3")
    cli("tool call --tool whoami --fresh true" + (f" --account {account}" if account else ""), {})
    picture(f"{case}-first-401")
    time.sleep(63)
    signs_out(case)
    time.sleep(6)
    picture(f"{case}-notification")
    screen.click(640, 85) if desktop == "gnome" else screen.click(1202, 135)
    if desktop == "xfce":
        if not until(f"OwnMCP is on top after the press, {case}", lambda: mapped() and on_top(), 10):
            missed.append(f"OwnMCP is not on top after the press, {case}")
        note("keyboard after the press,", case, "OwnMCP" if in_front() else "another window")
    time.sleep(4)
    picture(f"{case}-after-the-press")
    inside("journalctl --user -b --no-pager -o cat | grep -E 'accounts in need|^shown|window (hidden|visible)|NoticeFailed' | tail -8")
    cli("account list")
    if case == "behind":
        code, again = cli("account connect", {"form": "start", "account": account})
        time.sleep(10); screen.press("ret"); time.sleep(4); picture("signed-in-again")
        try:
            attempt = json.loads(again.splitlines()[-1]); attempt = attempt.get("attempt") or attempt.get("id")
        except Exception:
            attempt = None
        for state in ("opening", "waiting", "checking"):
            _, out = cli("account connect", {"form": "follow", "attempt": attempt, "state": state}, 40)
            if '"connected"' in out:
                break
        time.sleep(2)
inside("grep -a -E 'SPEECH OUTPUT|SPEECH: Speaking|Speak' /tmp/orca.log | tail -60")
inside("grep -a 'SPEECH OUTPUT' /tmp/orca.log | grep -a -i 'signed out' | tail -5")
if desktop == "xfce":
    inside("journalctl --user -b --no-pager -o short-precise -u signals | grep -v -E 'Notify$|ServerInformation' | tail -60")
    inside("cat ~/.xsession-errors | tail -40")
    screen.click(80, 147); time.sleep(1)
    cli("account list")
    code, again = cli("account connect", {"form": "start", "account": account})
    time.sleep(10); screen.press("ret"); time.sleep(4)
    attempt = json.loads(again.splitlines()[-1]).get("attempt")
    for state in ("opening", "waiting", "checking"):
        _, out = cli("account connect", {"form": "follow", "attempt": attempt, "state": state}, 40)
        if '"connected"' in out:
            break
    time.sleep(3)
    picture("visible-before")
    inside(f"{SESSION}systemctl --user restart site; sleep 3")
    cli("tool call --tool whoami --fresh true" + (f" --account {account}" if account else ""), {})
    time.sleep(63)
    signs_out("in front")
    time.sleep(75)
    picture("visible-after")
inside("ls -R ~/.local/share/dev.ownmcp* ~/.local/state 2>/dev/null | head -30; journalctl --user -b --no-pager | grep -i -E 'ownmcp|orca' | tail -40")
screen.on = False
time.sleep(2)
subprocess.run("mogrify -resize 1280x -format jpg frames/*.ppm; rm -f frames/*.ppm", shell=True)
subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", "4", "-pattern_type", "glob", "-i", f"frames/{desktop}-*.jpg", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "28", f"round-{desktop}.mp4"])
inside("sudo poweroff", 10)
for what in missed:
    note("NOT", what)
sys.exit(1 if missed else 0)
