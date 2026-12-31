import pathlib, sys
F = {
    "message-in-the-app": ("    if tell_apart(reason) {\n        leave(1)\n    }\n", "    let _ = tell_apart;\n"),
    "reason-lost": ("            .env(REASON, reason)\n", "            .env(REASON, if reason.is_empty() { reason } else { NO_ANSWER })\n"),
    "app-stays": ("    if tell_apart(reason) {\n        leave(1)\n    }\n", "    if tell_apart(reason) {\n        loop {\n            std::thread::park();\n        }\n    }\n"),
}
old, new = F[sys.argv[1]]
p = pathlib.Path("apps/desktop/src-tauri/src/main.rs"); t = p.read_text(encoding="utf-8")
assert t.count(old) == 1, sys.argv[1]
p.write_text(t.replace(old, new), encoding="utf-8", newline="\n")
