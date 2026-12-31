import pathlib, sys
I = "apps/desktop/src-tauri/src/instance.rs"
F = {
    "handle-kept": ("!mutex.is_null() && unsafe { CloseHandle(mutex) } != 0", "let _ = CloseHandle;\n    !mutex.is_null()", I),
    "not-asked": ("while has_a_mutex() && !has_a_window()", "while has_a_mutex() && !has_a_window() && deadline < Instant::now()", I),
    "window-not-asked": ("&& !has_a_window()", "&& (has_a_window() || true)", I),
    "background-told": ("runs_or_has_ended() && !background()", "runs_or_has_ended()", "apps/desktop/src-tauri/src/main.rs"),
}
old, new, path = F[sys.argv[1]]
p = pathlib.Path(path); t = p.read_text(encoding="utf-8")
assert t.count(old) == 1, sys.argv[1]
p.write_text(t.replace(old, new), encoding="utf-8", newline="\n")
