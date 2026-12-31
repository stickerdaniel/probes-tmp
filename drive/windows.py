import os
import pathlib
import shutil
import subprocess
import time

HERE = pathlib.Path.cwd()
SILENT = HERE / "silent"
PROGRAM = HERE / "install" / "program.exe"
NEXT = HERE / "next.exe"
DRIVE = "Z:\\"


def say(*words):
    print(f"{time.time() - BEGUN:7.1f}", *words, flush=True)


def running():
    listed = subprocess.run(["powershell", "-NoProfile", "-Command", "Get-CimInstance Win32_Process -Filter \"Name='program.exe'\" | ForEach-Object { \"$($_.ProcessId) $($_.CommandLine)\" }"], capture_output=True, text=True).stdout
    return [line[:120] for line in listed.splitlines() if line.strip()]


def replaced():
    try:
        shutil.copyfile(NEXT, PROGRAM)
        return "yes"
    except OSError as error:
        return f"no, {error.winerror} {error.strerror}"


def program(*words, limit=30, **env):
    begun = time.time()
    child = subprocess.Popen([str(PROGRAM), *words], env={**os.environ, **env}, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
    try:
        child.wait(limit)
        ended = f"ended after {time.time() - begun:.1f} s"
    except subprocess.TimeoutExpired:
        ended = f"still there after {limit} s"
    return child, ended


def silence(name):
    for index in range(3):
        (HERE / "served" / f"{name}-{index}.txt").write_text("x" * 100)
    SILENT.touch()
    return [f"{DRIVE}{name}-{index}.txt" for index in range(3)]


def answer():
    SILENT.unlink(missing_ok=True)
    end = time.time() + 90
    while running() and time.time() < end:
        time.sleep(1)
    say("  after the answer:", running() or "nothing runs", "| drive:", os.path.exists(DRIVE))
    subprocess.run(["taskkill", "/F", "/IM", "program.exe"], capture_output=True)
    time.sleep(3)


BEGUN = time.time()
say("drive answers:", os.path.exists(DRIVE), os.listdir(DRIVE))
child, ended = program("engine", *silence("open")[:1])
SILENT.unlink()
say("control:", ended, child.stdout.read().replace("\n", " | "))
answer()
for ends in ("exit", "kill"):
    child, ended = program("engine", *silence(f"helper-{ends}"), ENDS=ends)
    say(f"engine with a helper, {ends}:", ended)
    for second in (1, 5, 30):
        time.sleep(second)
        left = running()
        say(f"  {second} s later:", left or "nothing runs", "| exe replaced:", replaced())
    subprocess.run(["taskkill", "/F", "/IM", "program.exe"], capture_output=True)
    time.sleep(3)
    say("  after taskkill:", running() or "nothing runs", "| exe replaced:", replaced())
    answer()
child, ended = program("reads", *silence("reads"))
say("engine that reads by itself:", ended, running() or "nothing runs", "| exe replaced:", replaced())
answer()
child, ended = program("reads", *silence("long"), limit=200, WAIT="180000")
say("how long a read waits:", ended, child.stdout.read().replace("\n", " | ") if child.poll() is not None else "")
answer()
