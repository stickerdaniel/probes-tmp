import pathlib, re
p = pathlib.Path("apps/desktop/src-tauri/windows/hooks.nsh"); t = p.read_text(encoding="utf-8")
def note(m):
    i, text = m[1], m[2]
    lines = ["Push $9", "Push $8", "System::Call 'kernel32::GetCurrentProcessId() i.r8'", 'FileOpen $9 "$LOCALAPPDATA\\ownmcp-setups.txt" a', "FileSeek $9 0 END",
        f"FileWrite $9 `SETUP $8 {text}$\\r$\\n`", "FileClose $9", "Pop $8", "Pop $9", f'Abort "{text}"']
    return "\n".join(i + line for line in lines)
t, n = re.subn(r'^( *)Abort "([^"\n]+)"$', note, t, flags=re.M)
assert n >= 9, n
p.write_text(t, encoding="utf-8", newline="\n"); print(n, "reasons noted")
