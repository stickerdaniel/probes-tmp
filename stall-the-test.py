import pathlib
p = pathlib.Path("apps/desktop/src-tauri/tests/owner.rs"); t = p.read_text()
a = t.index("fn a_click_beside_the_message_of_a_failed_start_opens_the_only_app")
line = "    let refused = shell(&home)\n"
i = t.index(line, a)
t = t[:i] + '''    let mut stall = Command::new("python3")
        .arg(std::env::var("DELAY").expect("the script"))
        .arg(home.path().join("data"))
        .spawn()
        .expect("the stall");
''' + t[i:]
end = "    owner_of(&home, &clicked.0, &[], Overlap::Retiring);\n"
j = t.index(end, i) + len(end)
t = t[:j] + '    assert!(stall.wait().expect("the stall ends").success());\n' + t[j:]
p.write_text(t)
