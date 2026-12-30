"""deny.py seccomp|landlock <command...>: runs the command without a network, with no right of an administrator.
seccomp: socket() of IPv4 and IPv6 answers EPERM. landlock: no TCP and, where the kernel has it, no UDP."""
import ctypes, os, struct, sys
libc = ctypes.CDLL(None, use_errno=True)
def checked(result):
    if result < 0: raise OSError(ctypes.get_errno(), os.strerror(ctypes.get_errno()))
    return result
checked(libc.prctl(38, 1, 0, 0, 0))
if sys.argv[1] == "seccomp":
    rows = [(0x20, 0, 0, 0), (0x15, 0, 5, 41), (0x20, 0, 0, 16), (0x15, 2, 0, 2), (0x15, 1, 0, 10), (0x15, 0, 1, 17), (0x06, 0, 0, 0x00050001), (0x06, 0, 0, 0x7FFF0000)]
    code = b"".join(struct.pack("HBBI", *row) for row in rows)
    held = ctypes.create_string_buffer(code)
    program = struct.pack("HxxxxxxP", len(rows), ctypes.addressof(held))
    checked(libc.prctl(22, 2, program, 0, 0))
else:
    abi = checked(libc.syscall(444, None, 0, 1))
    rights = 0b1111 if abi >= 10 else 0b11
    print(f"landlock abi {abi}", file=sys.stderr)
    rules = checked(libc.syscall(444, struct.pack("QQQ", 0, rights, 0), 24, 0))
    checked(libc.syscall(446, rules, 0))
os.execvp(sys.argv[2], sys.argv[2:])
