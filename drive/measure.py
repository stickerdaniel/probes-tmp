import json
import os
import pathlib
import shutil
import signal
import subprocess
import sys
import threading
import time
import tomllib

APP, DIST, OUT = (pathlib.Path(value).resolve() for value in sys.argv[1:4])
KIND = sys.argv[4]
DRIVE = pathlib.Path("/mnt/drive")
SERVED = pathlib.Path("/srv/drive")
HOMES = pathlib.Path("/var/tmp/homes")
COMMAND = str(DIST / "ownmcp")
SETTINGS = '[mcp_servers.other]\ncommand = "true"\n'


def root(*command, check=True):
    return subprocess.run(["sudo", *command], check=check, capture_output=True, text=True)


class Nfs:
    def attach(self):
        root("sh", "-c", f"echo '{SERVED} 127.0.0.1(rw,sync,no_subtree_check,no_root_squash)' > /etc/exports && exportfs -ra")
        root("mount", "-t", "nfs", "-o", "hard,vers=4.2", f"127.0.0.1:{SERVED}", str(DRIVE))

    def silence(self):
        root("iptables", "-I", "INPUT", "-p", "tcp", "--dport", "2049", "-j", "DROP")

    def answer(self):
        root("iptables", "-D", "INPUT", "-p", "tcp", "--dport", "2049", "-j", "DROP", check=False)


class Sshfs:
    def attach(self):
        subprocess.run(["sshfs", "-o", "StrictHostKeyChecking=no", f"127.0.0.1:{SERVED}", str(DRIVE)], check=True)

    def silence(self):
        subprocess.run(["pkill", "-STOP", "-f", "sftp-server"], check=True)

    def answer(self):
        subprocess.run(["pkill", "-CONT", "-f", "sftp-server"], check=False)


drive = {"nfs": Nfs, "sshfs": Sshfs}[KIND]()
if not DRIVE.is_mount():
    subprocess.run(["sudo", "install", "-d", "-o", str(os.getuid()), str(SERVED), str(DRIVE), str(HOMES)], check=True)
    drive.attach()


class Case:
    def __init__(self, name):
        self.name = name
        self.started = time.time()
        self.home = HOMES / name
        self.folder = DRIVE / name
        self.folder.mkdir(parents=True)
        for part in ("run", "data", "config", "cache"):
            (self.home / part).mkdir(parents=True, mode=0o700)
        self.out = OUT / KIND / name
        self.out.mkdir(parents=True)
        self.app = None
        self.watching = threading.Event()
        self.engines = None
        self.said = None

    def env(self, **more):
        home = str(self.home)
        folders = {"HOME": home, "XDG_RUNTIME_DIR": f"{home}/run", "XDG_DATA_HOME": f"{home}/data", "XDG_CONFIG_HOME": f"{home}/config", "XDG_CACHE_HOME": f"{home}/cache"}
        return {**{key: value for key, value in os.environ.items() if key != "CODEX_HOME"}, **folders, "WEBKIT_DISABLE_DMABUF_RENDERER": "1", **more}

    def tell(self, *words):
        line = f"{KIND} {self.name} {time.time() - self.started:7.1f} " + " ".join(str(word) for word in words)
        print(line, flush=True)
        with open(self.out / "lines.txt", "a") as lines:
            lines.write(line + "\n")

    def call(self, *words, limit=170, quiet=False):
        begun = time.time()
        try:
            ran = subprocess.run([COMMAND, *words, "--json"], env=self.env(), capture_output=True, text=True, timeout=limit)
            said = f"exit {ran.returncode} {' '.join((ran.stdout + ran.stderr).split())[:700]}"
        except subprocess.TimeoutExpired:
            said = f"no answer within {limit} s"
        took = time.time() - begun
        if not quiet:
            self.tell(f"[{' '.join(words)}] began {begun - self.started:.1f}, took {took:.1f} s, {said}")
        return took, said

    def engine(self):
        found = []
        for pid in subprocess.run(["pgrep", "-x", "ownmcp-engine"], capture_output=True, text=True).stdout.split():
            state = pathlib.Path(f"/proc/{pid}/stat")
            try:
                letter, parent = state.read_text().rsplit(")", 1)[1].split()[:2]
            except OSError:
                continue
            if self.app is not None and int(parent) not in (self.app.pid, 1):
                continue
            found.append(f"{pid}{letter}")
        return " ".join(found) or "none"

    def watch(self):
        def engines():
            while not self.watching.is_set():
                now = self.engine()
                if now != self.engines:
                    self.engines = now
                    self.tell("engines", now)
                time.sleep(0.2)

        def answers():
            while not self.watching.is_set():
                took, said = self.call("settings", "show", limit=60, quiet=True)
                word = f"{'slow' if took > 3 else 'quick'} {said[:160]}"
                if took > 3 or word != self.said:
                    self.tell(f"second call took {took:.1f} s, {word}")
                self.said = word
                time.sleep(1)

        for work in (engines, answers):
            threading.Thread(target=work, daemon=True).start()

    def start(self, **more):
        self.app = subprocess.Popen([str(APP)], env=self.env(**more), stdin=subprocess.DEVNULL, stdout=open(self.out / "app.log", "a"), stderr=subprocess.STDOUT)
        self.tell("app starts", json.dumps(more))

    def ready(self, within=90):
        end = time.time() + within
        while time.time() < end:
            took, said = self.call("settings", "show", limit=30, quiet=True)
            if said.startswith("exit 0"):
                return self.tell("engine answers")
            time.sleep(0.5)
        self.tell("engine does not answer:", said)

    def quit(self):
        begun = time.time()
        self.app.send_signal(signal.SIGTERM)
        try:
            self.app.wait(40)
        except subprocess.TimeoutExpired:
            self.tell("app stays 40 s after SIGTERM")
            self.app.kill()
            self.app.wait()
        self.tell(f"app gone after {time.time() - begun:.1f} s, engines {self.engine()}")

    def picture(self, name):
        subprocess.run(["import", "-window", "root", str(self.out / f"{name}.png")], check=False, timeout=30)

    def silence(self):
        root("sh", "-c", "sync; echo 3 > /proc/sys/vm/drop_caches")
        drive.silence()
        self.tell("DRIVE SILENT")

    def answer(self):
        drive.answer()
        self.tell("DRIVE ANSWERS")

    def stack(self):
        for word in self.engine().split():
            pid = word[:-1]
            if pid.isdigit():
                read = root("cat", f"/proc/{pid}/stack", check=False).stdout.split("\n")
                self.tell("stack", pid, " < ".join(line.split("+")[0].replace("[<0>] ", "") for line in read[:7]))

    def later(self, *words, limit=170):
        asked = threading.Thread(target=self.call, args=words, kwargs={"limit": limit}, daemon=True)
        asked.start()
        return asked

    def pictures(self, *seconds):
        begun = time.time()
        for second in seconds:
            time.sleep(max(0, begun + second - time.time()))
            self.picture(f"{second:03d}")
            if second in (5, 30):
                self.stack()

    def finish(self):
        drive.answer()
        time.sleep(1)
        self.watching.set()
        if self.app.poll() is None:
            self.quit()
        subprocess.run(["pkill", "-KILL", "-x", "ownmcp-engine"], check=False)
        time.sleep(1)
        for log in (self.home / "data").rglob("*.log"):
            shutil.copy(log, self.out / f"log-{log.name}")


def seeded(case, folder):
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "config.toml").write_text(SETTINGS)
    return str(folder)


def assistants(case, name):
    subprocess.run(["xdotool", "mousemove", "83", "152", "click", "1"], check=False)
    time.sleep(3)
    case.picture(name)


def connected(case, **more):
    case.start(**more)
    case.ready()
    case.call("client", "connect", "--client", "codex-cli")
    assistants(case, "start")


def control(case):
    connected(case, CODEX_HOME=seeded(case, case.folder / "codex"))
    for words in (("client", "list"), ("client", "setup"), ("client", "detect"), ("client", "undo", "--client", "codex-cli")):
        case.call(*words)


def undo_current(case):
    connected(case, CODEX_HOME=seeded(case, case.folder / "codex"))
    case.watch()
    case.silence()
    case.later("client", "undo", "--client", "codex-cli")
    case.pictures(5, 12, 20, 30, 60, 100, 150)
    case.answer()
    case.pictures(10, 30)
    case.call("client", "undo", "--client", "codex-cli", limit=40)


def idle(case):
    connected(case, CODEX_HOME=seeded(case, case.folder / "codex"))
    case.watch()
    case.silence()
    for words in (("client", "list"), ("client", "setup"), ("client", "detect")):
        case.call(*words, limit=40)
    case.pictures(10, 30)


def undo_former(case):
    connected(case, CODEX_HOME=seeded(case, case.folder / "codex"))
    case.quit()
    seeded(case, case.home / ".codex")
    case.start()
    case.ready()
    case.watch()
    case.silence()
    case.later("client", "undo", "--client", "codex-cli")
    case.pictures(5, 12, 20, 30, 60, 100, 150)
    case.quit()
    case.start()
    time.sleep(8)
    assistants(case, "again")
    case.pictures(10, 30, 60, 120)
    case.answer()
    case.pictures(15, 40)
    case.call("client", "undo", "--client", "codex-cli", limit=40)


def connect_other(case):
    connected(case, CODEX_HOME=seeded(case, case.folder / "codex"))
    case.watch()
    case.silence()
    case.later("client", "connect", "--client", "claude-code", limit=60)
    case.pictures(5, 30, 60)


def program_path(case):
    places = case.folder / "bin"
    places.mkdir()
    seeded(case, case.home / ".codex")
    case.start(PATH=f"{places}:{os.environ['PATH']}")
    case.ready()
    case.watch()
    case.silence()
    assistants(case, "assistants")
    case.call("client", "detect", limit=40)
    case.later("client", "connect", "--client", "codex-cli", limit=60)
    case.pictures(5, 30, 60)


def asked(case, name):
    entry = tomllib.loads((SERVED / case.name / "codex" / "config.toml").read_text())["mcp_servers"].get("ownmcp") or case.entry
    case.entry = entry
    asker = next(pathlib.Path.cwd().glob("app/apps/engine/test/zz-ask.ts"))
    ran = subprocess.run(["bun", str(asker), name, entry["command"], *entry["args"]], env=case.env(), capture_output=True, text=True, timeout=40)
    for line in (ran.stdout + ran.stderr).splitlines():
        case.tell(line[:520])


def restart_by_hand(case):
    subprocess.run(["xdotool", "mousemove", "1157", "378", "click", "1"], check=False)
    case.tell("pressed Restart engine")


def access(case):
    connected(case, CODEX_HOME=seeded(case, case.folder / "codex"))
    case.entry = None
    asked(case, "before")
    case.call("client", "undo", "--client", "codex-cli")
    asked(case, "after a healthy undo")


def access_silent(case):
    connected(case, CODEX_HOME=seeded(case, case.folder / "codex"))
    case.entry = None
    asked(case, "before")
    case.watch()
    case.silence()
    case.call("client", "undo", "--client", "codex-cli", limit=60)
    time.sleep(6)
    asked(case, "after the undo, drive silent")
    case.call("client", "list", limit=30)
    case.answer()
    time.sleep(8)
    asked(case, "after the undo, drive back")
    assistants(case, "after")


def back_again(case):
    connected(case, CODEX_HOME=seeded(case, case.folder / "codex"))
    case.quit()
    seeded(case, case.home / ".codex")
    case.start()
    case.ready()
    case.watch()
    case.silence()
    case.later("client", "undo", "--client", "codex-cli")
    time.sleep(125)
    subprocess.run(["xdotool", "mousemove", "83", "763", "click", "1"], check=False)
    time.sleep(3)
    case.picture("settings-silent")
    case.answer()
    begun = time.time()

    def alone():
        subprocess.run(["cat", str(case.folder / "codex" / "config.toml")], capture_output=True)
        case.tell(f"another program reads the drive {time.time() - begun:.1f} s after it answers")

    threading.Thread(target=alone, daemon=True).start()
    time.sleep(5)
    restart_by_hand(case)
    time.sleep(8)
    case.picture("settings-back")
    for _ in range(8):
        case.call("client", "list", limit=30)
        time.sleep(12)
    case.picture("settings-later")
    case.call("client", "undo", "--client", "codex-cli", limit=40)


def unmounted(case):
    connected(case, CODEX_HOME=seeded(case, case.folder / "codex"))
    case.watch()
    root("umount", "-l", str(DRIVE))
    case.tell("DRIVE UNMOUNTED")
    case.call("client", "undo", "--client", "codex-cli", limit=40)
    drive.attach()


def entry(case, folder):
    text = (SERVED / case.name / folder / "config.toml").read_text()
    case.tell("entry in the file:", "ownmcp" in text)


def new_undo(case):
    connected(case, CODEX_HOME=seeded(case, case.folder / "codex"))
    case.entry = None
    asked(case, "before")
    case.watch()
    case.silence()
    time.sleep(2)
    for words in (("list",), ("setup",), ("detect",)):
        case.call("client", *words, limit=40)
    case.call("client", "undo", "--client", "codex-cli", limit=60)
    asked(case, "after the undo, drive silent")
    case.call("client", "setup", limit=40)
    assistants(case, "silent")
    case.call("client", "undo", "--client", "codex-cli", limit=60)
    case.call("client", "connect", "--client", "codex-cli", limit=60)
    case.call("client", "connect", "--client", "claude-code", limit=60)
    entry(case, "codex")
    case.answer()
    for _ in range(12):
        time.sleep(5)
        case.call("client", "setup", limit=40)
        if "ownmcp" not in (SERVED / case.name / "codex" / "config.toml").read_text():
            break
    entry(case, "codex")
    case.call("client", "connect", "--client", "codex-cli", limit=60)
    entry(case, "codex")


def new_restart(case):
    folder = seeded(case, case.folder / "codex")
    connected(case, CODEX_HOME=folder)
    case.watch()
    case.silence()
    time.sleep(2)
    case.call("client", "undo", "--client", "codex-cli", limit=60)
    begun = time.time()
    case.quit()
    case.tell(f"quit took {time.time() - begun:.1f} s")
    begun = time.time()
    case.start(CODEX_HOME=folder)
    case.ready()
    case.tell(f"start took {time.time() - begun:.1f} s")
    case.call("client", "setup", limit=40)
    time.sleep(30)
    entry(case, "codex")
    case.answer()
    for _ in range(12):
        time.sleep(5)
        if "ownmcp" not in (SERVED / case.name / "codex" / "config.toml").read_text():
            break
    entry(case, "codex")
    case.call("client", "setup", limit=40)


def helpers(case):
    pids = subprocess.run(["pgrep", "-f", "ownmcp-engine file-check"], capture_output=True, text=True).stdout.split()
    held = [f"{pid} {len(list(pathlib.Path(f'/proc/{pid}/task').iterdir()))} threads" for pid in pids if pathlib.Path(f"/proc/{pid}/task").exists()]
    case.tell("helpers", held)


def new_path(case):
    places = [case.folder / f"bin{number}" for number in range(6)]
    for place in places:
        place.mkdir()
    seeded(case, case.home / ".codex")
    case.start(PATH=":".join([*map(str, places), os.environ["PATH"]]))
    case.ready()
    case.watch()
    case.silence()
    time.sleep(2)
    case.call("client", "detect", limit=40)
    helpers(case)
    case.call("client", "connect", "--client", "codex-cli", limit=60)
    case.call("client", "undo", "--client", "codex-cli", limit=40)
    helpers(case)


def new_link(case):
    folder = case.home / ".codex"
    folder.mkdir(parents=True)
    (case.folder / "config.toml").write_text(SETTINGS)
    (folder / "config.toml").symlink_to(case.folder / "config.toml")
    connected(case)
    case.watch()
    case.silence()
    time.sleep(2)
    case.call("client", "setup", limit=40)
    case.call("client", "connect", "--client", "claude-code", limit=40)
    case.call("client", "undo", "--client", "codex-cli", limit=40)
    case.call("client", "setup", limit=40)
    time.sleep(10)
    helpers(case)
    case.answer()
    time.sleep(40)
    case.call("client", "setup", limit=40)
    helpers(case)


def new_back_alone(case):
    folder = seeded(case, case.folder / "codex")
    connected(case, CODEX_HOME=folder)
    case.watch()
    case.silence()
    time.sleep(2)
    case.call("client", "undo", "--client", "codex-cli", limit=60)
    time.sleep(125)
    entry(case, "codex")
    case.answer()
    begun = time.time()
    gone = None
    while time.time() - begun < 180:
        if gone is None and "ownmcp" not in (SERVED / case.name / "codex" / "config.toml").read_text():
            gone = time.time() - begun
            case.tell(f"entry gone {gone:.1f} s after the drive answers, no second program")
        time.sleep(0.5)
    entry(case, "codex")
    case.call("client", "setup", limit=40)


def until_gone(case, since, limit):
    begun = time.time()
    while time.time() - begun < limit:
        if "ownmcp" not in (SERVED / case.name / "codex" / "config.toml").read_text():
            case.tell(f"entry gone {time.time() - begun:.1f} s after {since}")
            return
        time.sleep(0.5)
    case.tell(f"entry still there {limit} s after {since}")


def new_not_mounted(case):
    folder = seeded(case, case.folder / "codex")
    connected(case, CODEX_HOME=folder)
    case.watch()
    case.silence()
    time.sleep(2)
    case.call("client", "undo", "--client", "codex-cli", limit=60)
    case.quit()
    case.answer()
    time.sleep(3)
    case.tell("umount", root("umount", "-l", str(DRIVE), check=False).returncode)
    case.start(CODEX_HOME=folder)
    case.ready()
    case.call("client", "setup", limit=40)
    time.sleep(15)
    entry(case, "codex")
    drive.attach()
    until_gone(case, "the mount", 150)
    case.call("client", "setup", limit=40)


def new_replaced(case):
    connected(case, CODEX_HOME=seeded(case, case.folder / "codex"))
    case.watch()
    case.silence()
    time.sleep(2)
    case.call("client", "undo", "--client", "codex-cli", limit=60)
    case.tell("umount", root("umount", "-l", str(DRIVE), check=False).returncode)
    drive.attach()
    until_gone(case, "the new mount, the old one stays silent", 180)
    helpers(case)
    case.call("client", "setup", limit=40)


def new_click(case):
    connected(case, CODEX_HOME=seeded(case, case.folder / "codex"))
    case.watch()
    case.silence()
    time.sleep(2)
    case.call("client", "undo", "--client", "codex-cli", limit=60)
    time.sleep(12)
    case.tell("umount", root("umount", "-l", str(DRIVE), check=False).returncode)
    drive.attach()
    entry(case, "codex")
    case.call("client", "undo", "--client", "codex-cli", limit=60)
    entry(case, "codex")
    case.call("client", "setup", limit=40)


ALL = (new_undo, new_restart, new_path, new_link, new_not_mounted, *((new_replaced, new_click) if KIND == "sshfs" else ()))


def main():
    for work in ALL:
        case = Case(work.__name__)
        try:
            work(case)
        except Exception as error:
            case.tell("PROBE ERROR", repr(error))
        finally:
            case.finish()


if __name__ == "__main__":
    main()
