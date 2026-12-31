import os
import pathlib
import signal
import subprocess
import sys
import time

from measure import DRIVE, SERVED, drive, root

HERE = pathlib.Path(__file__).parent
LEFT = 12


def state(pid):
    try:
        parts = pathlib.Path(f"/proc/{pid}/task").iterdir()
        return "".join(sorted(part.joinpath("stat").read_text().rsplit(")", 1)[1].split()[0] for part in parts))
    except OSError:
        return "gone"


def end(child, within):
    try:
        child.wait(within)
        return True
    except subprocess.TimeoutExpired:
        return False


def round_of(mode, count, how):
    folder = f"{mode}-{count}-{how}"
    for index in range(count):
        (SERVED / folder).mkdir(exist_ok=True)
        (SERVED / folder / f"file-{index}").write_text("x")
    root("sh", "-c", "sync; echo 3 > /proc/sys/vm/drop_caches")
    drive.silence()
    begun = time.time()
    child = subprocess.Popen(["bun", str(HERE / "reads.ts"), mode, str(DRIVE / folder), str(count)], env={**os.environ, "STAY": "1" if how == "kill" else "0"}, stdout=subprocess.PIPE, text=True)
    if how == "kill":
        time.sleep(LEFT + 2)
        child.send_signal(signal.SIGKILL)
    ended = end(child, LEFT + 8)
    print(f"{type(drive).__name__} {mode} x{count} {how}: ended {ended} after {time.time() - begun:.1f} s, threads {state(child.pid)}", flush=True)
    left = subprocess.run(["pgrep", "-af", str(DRIVE / folder)], capture_output=True, text=True).stdout.strip()
    print("  still there:", left or "nothing", flush=True)
    drive.answer()
    child.wait(60)
    print("  after the answer:", state(child.pid), flush=True)
    for line in child.stdout.read().splitlines():
        print("  ", line, flush=True)
    time.sleep(3)


for mode, count in (("async", 1), ("async", 8), ("async", 64), ("child", 1), ("child", 8)):
    for how in ("exit", "kill"):
        round_of(mode, count, how)
