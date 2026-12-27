import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
E = "apps/engine/src/need.ts"
T = "apps/engine/src/need.test.ts"
G = "apps/engine/src/engine.ts"
S = "apps/engine/src/shell-control.test.ts"
NEED = "apps/desktop/src-tauri/src/need.rs"
NOTICE = "apps/desktop/src-tauri/src/notice.rs"
MAIN = "apps/desktop/src-tauri/src/main.rs"
TRAY = "apps/desktop/src-tauri/tests/tray.rs"
APP = "an_account_in_need_marks"
SERVICE = "a_notification_belongs"
TOAST = "apps/desktop/src-tauri/src/toast.rs"
FRAMES = "apps/desktop/src-tauri/tests/frames.rs"
FRAME, WORDS = "the_system_title_bar", "a_toast_keeps_the_words"
WITHDRAW = "fine.iter().for_each(|account| report(service.withdraw(account)));"
ONCE, LABEL, FAILED, AGAIN, NAME = "once after the start", "only while its site has several", "a failed read", "did not take", "another name"
LATE = (MAIN, "    if decision == Check::Focus {\n", "    let decision = if decision == Check::Focus && attempt.is_some_and(|at| at.deadline > Instant::now() + FOCUS_WITHIN.saturating_sub(Duration::from_millis(700))) { Check::Wait } else { decision };\n    if decision == Check::Focus {\n")
NEW = "!in_front && lacks(&before, &now.account)"
CONTROL = "apps/desktop/crates/control/src/handler.rs"
LEARNS = "first account is connected"
faults = {
    "connected-alone-is-not-told": ([(E, "JSON.stringify(needs)", "JSON.stringify(needs.accounts)")], T, LEARNS),
    "a-disconnected-account-counts": ([(E, 'known.some(({ state }) => state !== "disconnected" && state !== "deleting")', "known.length > 0")], T, LEARNS),
    "an-account-in-need-does-not-count": ([(E, 'state !== "disconnected" && state', 'state !== "disconnected" && !needsPerson(state) && state')], T, LEARNS),
    "the-shell-hears-the-opposite": ([(CONTROL, "shell.need(accounts, connected)", "shell.need(accounts, !connected)")], CONTROL, "the_shell_dispatches_exactly"),
    "the-first-message-brings-no-question": ([(NEED, "Question(Mutex<Asking>);", "Question(Mutex<Asking>, std::sync::atomic::AtomicBool);"), (NEED, "        self.asks(|before| match before {\n", "        let first = !self.1.swap(true, std::sync::atomic::Ordering::SeqCst);\n        self.asks(|before| match before {\n            _ if first => Asking::Unneeded,\n")], NEED, "waits_for_the_window"),
    "the-first-message-in-front-brings-no-question": ([(NEED, "Question(Mutex<Asking>);", "Question(Mutex<Asking>, std::sync::atomic::AtomicBool);"), (NEED, "        self.asks(|before| match before {\n", "        let first = !self.1.swap(true, std::sync::atomic::Ordering::SeqCst);\n        self.asks(|before| match before {\n            _ if first => Asking::Unneeded,\n")], NEED, "at_once_in_front"),
    "the-question-comes-without-an-account": ([(NEED, "            _ if !connected => Asking::Unneeded,\n", "")], NEED, "before_an_account_is_connected"),
    "the-question-outlives-the-account": ([(NEED, "_ if !connected => Asking::Unneeded", "Asking::Unneeded if !connected => Asking::Unneeded")], NEED, "after_the_last_account"),
    "the-question-is-lost-behind": ([(NEED, "_ => Asking::Due,", "_ => Asking::Unneeded,")], NEED, "waits_for_the_window"),
    "the-question-only-waits": ([(NEED, "_ if in_front => Asking::Asked", "_ if in_front => Asking::Due")], NEED, "at_once_in_front"),
    "a-message-asks-again": ([(NEED, "            Asking::Asked => Asking::Asked,\n", "")], NEED, "waits_for_the_window"),
    "the-question-comes-with-each-front": ([(NEED, "before != Asking::Asked && *asking == Asking::Asked", "*asking == Asking::Asked")], NEED, "waits_for_the_window"),
    "a-press-without-a-link-opens-nothing": ([(NEED, ".unwrap_or_else(|| ACCOUNTS.to_owned())", ".unwrap_or_default()")], NEED, "without_a_link_of_ours"),
    "a-foreign-link-is-taken": ([(NEED, "link.filter(|link| link.starts_with(crate::links::SCHEME))", "link")], NEED, "without_a_link_of_ours"),
}


def read(path):
    return open(path, encoding="utf-8").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="\n").write(text)


wrong = [(name, path, read(path).count(old)) for name, (edits, _, _) in faults.items() for path, old, _ in edits if read(path).count(old) != 1]
if wrong:
    print("These faults do not hit exactly one place:", wrong)
    sys.exit(1)
if dry:
    print(f"{len(faults)} faults, each hits one place")
    sys.exit(0)


def sh(file, only):
    if file.endswith(".test.ts"):
        return subprocess.run(["bun", "test", "--timeout", "120000", f"./{file}", "-t", only], capture_output=True, text=True)
    if file == CONTROL:
        return subprocess.run(["cargo", "test", "--manifest-path", "apps/desktop/Cargo.toml", "-p", "ownmcp-control", "--test", "handler"], capture_output=True, text=True)
    cargo = ["cargo", "test", "--manifest-path", "apps/desktop/Cargo.toml", "-p", "ownmcp"]
    if file == FRAMES:
        return subprocess.run([*cargo, "--features", "custom-protocol,webview-probe", "--test", "frames", only, "--", "--nocapture"], capture_output=True, text=True, encoding="utf-8", errors="replace")
    if file in (NEED, TOAST):
        return subprocess.run([*cargo, "--bin", "ownmcp", only], capture_output=True, text=True)
    if file == TRAY:
        return subprocess.run(["dbus-run-session", "--", "xvfb-run", "-a", "-s", "-screen 0 1280x1024x24 -noreset", *cargo, "--features", "custom-protocol,webview-probe", "--test", "tray", only], capture_output=True, text=True, env={**os.environ, "WEBKIT_DISABLE_DMABUF_RENDERER": "1"})
    return subprocess.run(["bun", "run", "--cwd", "apps/desktop", "e2e", "--workers=2", "--project=chromium", "--retries=0", file, "-g", only], capture_output=True, text=True)


share, shares = (int(part) for part in os.environ.get("SHARE", "1/1").split("/"))
mine = [item for item in faults.items() if item[0] in (os.environ["NAMES"].split(",") if os.environ.get("NAMES") else faults) and ("ts" if item[1][1].endswith(".ts") else "windows" if item[1][1] in (TOAST, FRAMES) else "rust") in os.environ.get("ONLY", "ts rust").split()][share - 1 :: shares]
missed = []
for file, only in sorted({(file, only) for _, (_, file, only) in mine}):
    control = sh(file, only)
    output = control.stdout + control.stderr
    passed = re.findall(r"(\d+) pass(?:ed)?", output)
    print("control", file, only, control.returncode, passed, flush=True)
    if control.returncode != 0 or not passed or passed[-1] == "0":
        missed.append(f"control {only}")
        print(output[-4000:], flush=True)
for number in range(int(os.environ.get("ROUNDS") or 0)):
    again = sh(TRAY, SERVICE)
    print("round", number + 1, again.returncode, flush=True)
    if again.returncode != 0:
        missed.append(f"round {number + 1}")
        print((again.stdout + again.stderr)[-3000:], flush=True)
for name, (edits, file, only) in mine:
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    run = sh(file, only)
    for path, text in before.items():
        write(path, text)
    output = run.stdout + run.stderr
    failed = re.findall(r"(\d+) fail(?:ed)?", output)
    print(*re.findall(r"no notifications.*|NoticeFailed.*", output)[:3], sep="\n", flush=True)
    print(f"{name}: exit {run.returncode}, {failed[-1] if failed else 0} red", flush=True)
    green = name.startswith("green: ")
    if (run.returncode != 0) if green else (run.returncode == 0 or not failed or failed[-1] == "0"):
        missed.append(name)
        print(output[-2500:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
