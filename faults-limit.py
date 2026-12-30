import pathlib, sys
MAIN = "apps/desktop/src-tauri/src/main.rs"
F = {
    "no-limit": ("        std::thread::sleep(window_within());\n", "        std::thread::sleep(Duration::from_secs(86_400));\n", "starts_again_with_its_arguments"),
    "no-end-after-the-second": ("    if started_again {\n        unanswered(quiet)\n    }\n    let arguments", "    let arguments", "a_browser_that_never_answers"),
    "lock-kept": ("    *app.state::<Owner>().lease() = Lease::Released;\n    tauri_plugin_single_instance::destroy(app);\n    let next", "    let next", "starts_again_with_its_arguments"),
    "limit-after-the-window": ("            in_time();\n", "            drop(in_time);\n", "a_slow_start_whose_window"),
    "own-browser-kept": ("    browsers::end_own();\n", "", "a_second_click"),
    "every-browser-ended": ("entry.th32ParentProcessID == parent && ", "parent != 0 && ", "a_browser_that_never_answers", "apps/desktop/src-tauri/src/browsers.rs"),
}
name, old_new = sys.argv[1], F[sys.argv[1]]
p = pathlib.Path(old_new[3] if len(old_new) > 3 else MAIN); t = p.read_text(encoding="utf-8")
assert t.count(old_new[0]) == 1, name
p.write_text(t.replace(old_new[0], old_new[1]), encoding="utf-8", newline="\n")
print(old_new[2])
