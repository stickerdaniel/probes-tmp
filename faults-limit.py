import pathlib, sys
MAIN = "apps/desktop/src-tauri/src/main.rs"
F = {
    "no-limit": ("        std::thread::sleep(window_within());\n", "        std::thread::sleep(Duration::from_secs(86_400));\n", "a_start_whose_browser_ends"),
    "no-end-after-the-second": ("    if started_again {\n        unanswered(quiet)\n    }\n    let arguments", "    let arguments", "a_browser_that_never_answers"),
    "error-refused": ("                && !started_again\n            {\n", "                && !started_again\n                && std::env::args().len() > 99\n            {\n", "whose_web_view_fails"),
    "lock-kept": ("    *app.state::<Owner>().lease() = Lease::Released;\n    tauri_plugin_single_instance::destroy(app);\n    let next", "    let next", "a_new_start_opens_while"),
    "limit-after-the-window": ("            in_time();\n", "            drop(in_time);\n", "a_slow_start_whose_window"),
    "own-browser-kept": ("    browsers::end_own();\n", "", "a_second_click"),
    "every-browser-ended": ("entry.th32ParentProcessID == parent && ", "parent != 0 && ", "a_second_click", "apps/desktop/src-tauri/src/browsers.rs"),
}
if sys.argv[1] == "old-cleanup":
    p = pathlib.Path("apps/desktop/src-tauri/tests/explorer.rs"); t = p.read_text(encoding="utf-8")
    i = t.index("            $deadline = (Get-Date)"); j = t.index("            exit 0", i)
    p.write_text(t[:i] + t[j:], encoding="utf-8", newline="\n")
    sys.exit()
name, old_new = sys.argv[1], F[sys.argv[1]]
p = pathlib.Path(old_new[3] if len(old_new) > 3 else MAIN); t = p.read_text(encoding="utf-8")
assert t.count(old_new[0]) == 1, name
p.write_text(t.replace(old_new[0], old_new[1]), encoding="utf-8", newline="\n")
print(old_new[2])
