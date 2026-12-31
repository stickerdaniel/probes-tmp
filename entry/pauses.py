import pathlib
import sys

file = pathlib.Path(sys.argv[1])
text = file.read_text()
pause = "        std::thread::sleep(Duration::from_millis(2500));\n"
for old, new in [
    ("    window.maximize();", "    window.set_default_size(1280, 700);"),
    ('shell.send(&format!("need {account}=Work"));', 'shell.send(if hidden { "arrive assistants=Claude Code" } else { "arrive assistants=Codex" });'),
    ('format!("shown /accounts/{account}")', '"shown /assistants".to_owned()'),
    ('        poll("page from the notification"', pause + '        poll("page from the notification"'),
    ('        poll(&format!("window in front from {account}")', pause + '        poll(&format!("window in front from {account}")'),
]:
    assert text.count(old) == 1, old
    text = text.replace(old, new)
file.write_text(text)
