import os, pathlib, signal, sys, time
data, mode = f"XDG_DATA_HOME={sys.argv[1]}".encode(), os.environ["STALL"]
def supervised():
    for entry in pathlib.Path("/proc").iterdir():
        try:
            if b"--supervised" in (entry / "cmdline").read_bytes().split(b"\0") and data in (entry / "environ").read_bytes().split(b"\0"):
                yield int(entry.name)
        except (OSError, ValueError):
            pass
def locks(pid):
    try:
        return any(os.readlink(fd).endswith("engine.lock") for fd in pathlib.Path(f"/proc/{pid}/fd").iterdir())
    except OSError:
        return False
def state(pid):
    return pathlib.Path(f"/proc/{pid}/stat").read_text().rsplit(") ", 1)[1].split()
def orphaned(pid):
    try:
        parent = state(pid)[1]
        return data not in pathlib.Path(f"/proc/{parent}/environ").read_bytes().split(b"\0")
    except PermissionError:
        return True
    except OSError:
        return False
def first(wanted):
    end = time.monotonic() + 20
    while time.monotonic() < end:
        found = [pid for pid in supervised() if wanted(pid)]
        if found:
            return found[0]
        time.sleep(0.005)
    sys.exit("STALL nothing within 20 s")
old = first(lambda pid: orphaned(pid) and (mode == "early" or locks(pid)))
os.kill(old, signal.SIGSTOP)
print("STALL", mode, "old engine", old, "stopped, holds the lock:", locks(old), flush=True)
new = first(lambda pid: pid != old)
assert state(old)[0] == "T"
print("STALL new engine", new, "beside", old, flush=True)
time.sleep(1.2)
os.kill(old, signal.SIGCONT)
print("STALL old engine goes on", flush=True)
