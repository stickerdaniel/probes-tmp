import ctypes
import os
import pathlib
import shutil
import subprocess
import sys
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


def set_aside(number):
    aside = PROGRAM.with_name(f"program.exe.{number}.old")
    try:
        PROGRAM.rename(aside)
        shutil.copyfile(NEXT, PROGRAM)
    except OSError as error:
        return f"no, {error.winerror} {error.strerror}"
    child, ended = program("reads", str(HERE / "next.exe"))
    try:
        aside.unlink()
        left = "old file deleted"
    except OSError as error:
        left = f"old file stays, {error.winerror} {error.strerror}"
    return f"yes | new program: {ended}, {child.stdout.read().strip().splitlines()[1:2]} | {left}"


def in_job(flags, words):
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.CreateJobObjectW.restype = ctypes.c_void_p
    job = ctypes.c_void_p(kernel.CreateJobObjectW(None, None))
    limits = (ctypes.c_byte * 144)()
    ctypes.c_uint32.from_buffer(limits, 16).value = flags
    kept = kernel.SetInformationJobObject(job, 9, limits, 144)
    child = subprocess.Popen(words, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, env={**os.environ, "ENDS": "stay"}, creationflags=0x4)
    joined = kernel.AssignProcessToJobObject(job, ctypes.c_void_p(int(child._handle)))
    ctypes.WinDLL("ntdll").NtResumeProcess(ctypes.c_void_p(int(child._handle)))
    time.sleep(6)

    def active():
        counts = (ctypes.c_byte * 48)()
        kernel.QueryInformationJobObject(job, 1, counts, 48, None)
        return ctypes.c_uint32.from_buffer(counts, 40).value

    before = active()
    begun = time.time()
    kernel.TerminateJobObject(job, 1)
    seen = []
    for second in (0.5, 2, 10):
        time.sleep(max(0, begun + second - time.time()))
        seen.append(f"{second} s: {active()} active, engine {'there' if child.poll() is None else 'gone'}")
    left = running() or "nothing runs"
    kernel.CloseHandle(job)
    return f"job {kept} {joined} | before the end: {before} active | {' | '.join(seen)} | {left}"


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
    say("  set aside as the setup does:", set_aside(1 if ends == "exit" else 2))
    answer()
say("engine and helper in a job:", in_job(0x2000, [str(PROGRAM), "engine", *silence("job")]))
answer()
say("helper that leaves the job:", in_job(0x2800, [sys.executable, "drive/leaves.py", "0x01000000", str(PROGRAM), "helper", *silence("away")]))
say("  set aside as the setup does:", set_aside(3))
answer()
say("helper in a job of its own inside:", in_job(0x2000, [sys.executable, "drive/leaves.py", "0x0", str(PROGRAM), "helper", *silence("within")]))
answer()
child, ended = program("reads", *silence("reads"))
say("engine that reads by itself:", ended, running() or "nothing runs", "| exe replaced:", replaced())
answer()
