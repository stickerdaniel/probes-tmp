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
faults = {
    "every-change-is-told": ([(E, "    if (next === told) return;\n", "")], T, ONCE),
    "an-empty-first-list-stays-unsaid": ([(E, "let told: string | undefined;", 'let told: string | undefined = "[]";')], T, ONCE),
    "a-check-is-left-out": ([(E, "if (!needsPerson(state)) return [];", 'if (!needsPerson(state) || state === "checkpoint") return [];')], T, ONCE),
    "the-first-list-waits-for-a-change": ([(E, "Stream.merge(registry.changes, recipes.changes)", "Stream.drop(Stream.merge(registry.changes, recipes.changes), 1)")], T, "before the start"),
    "every-account-has-its-label": ([(E, "title: isOneOfSeveral ?", "title: isOneOfSeveral || true ?")], T, LABEL),
    "a-failed-read-is-an-empty-list": ([(E, "const accounts = yield* accountsInNeed;", "const accounts = yield* Effect.orElseSucceed(accountsInNeed, () => []);")], T, FAILED),
    "a-lost-list-counts-as-told": ([(E, "    if (next === told) return;\n", "    if (next === told) return;\n    told = next;\n")], T, AGAIN),
    "a-new-name-is-not-told": ([(E, "Stream.merge(registry.changes, recipes.changes)", "registry.changes")], T, NAME),
    "the-engine-tells-nothing": ([(G, "layerPlatformDispatcher, layerNeeds)", "layerPlatformDispatcher)")], S, "accounts in need after its start"),
    "only-the-first-is-told": ([(NEED, NEW + ").collect();", NEW + ").take(1).collect();")], NEED, "each_account_that_comes"),
    "a-told-account-is-told-again": ([(NEED, NEW, "!in_front")], NEED, "each_account_that_comes"),
    "the-first-list-is-told": ([(NEED, "            return Change::default();", "            return Change { told: accounts, ..Change::default() };")], NEED, "when_the_app_starts"),
    "the-front-is-not-asked": ([(NEED, NEW, "(in_front || !in_front) && lacks(&before, &now.account)")], NEED, "in_front_of_the_person"),
    "the-words-count": ([(NEED, "lacks(&before, &now.account)", "before.iter().all(|need| need.account != now.account || need.title != now.title)")], NEED, "changes_its_words"),
    "an-account-stays-in-need": ([(NEED, ".filter(|known| lacks(&accounts, &known.account))", ".filter(|_| accounts.is_empty())")], NEED, "leaves_the_list"),
    "a-window-behind-is-in-front": ([(NEED, "visible && !minimized && focused", "visible && !minimized && (focused || !focused)")], NEED, "only_a_visible"),
    "the-text-counts-one": ([(NEED, "Some([one]) => Some(one.title.replace('&', \"&&\")),\n", "")], NEED, "the_words_for_the_tray"),
    "a-label-breaks-the-line": ([(E, '.trim().replaceAll(/\\s+/gu, " ")', "")], T, LABEL),
    "markup-goes-out": ([(NEED, """.replace('<', "&lt;")""", "")], NEED, "a_title_stays_text"),
    "an-ampersand-marks-a-key": ([(NEED, """one.title.replace('&', "&&")""", "one.title.clone()")], NEED, "an_ampersand"),
    "the-app-tells-in-front": ([(NEED, NEW, "(in_front || !in_front) && lacks(&before, &now.account)")], TRAY, APP),
    "a-press-opens-the-list": ([(NOTICE, "Some(shown.list().get(&number)?.link.clone())", "shown.list().get(&number).map(|_| crate::need::ACCOUNTS.to_owned())")], TRAY, APP),
    "any-action-opens": ([(NOTICE, ".filter(|(_, action)| action == PRESSED)", ".filter(|(_, action)| !action.is_empty())")], TRAY, APP),
    "the-text-goes-out-as-markup": ([(NOTICE, "if self.reads_markup { escaped", "if !self.reads_markup { escaped")], TRAY, APP),
    "the-notification-stays": ([(NOTICE, WITHDRAW, "let _ = (service, &fine);")], TRAY, APP),
    "a-missing-service-ends-the-notices": ([(NOTICE, 'report(show(&mut service, need, &open));', 'if let Err(error) = show(&mut service, need, &open) { eprintln!("NoticeFailed: {error}"); return; }')], TRAY, APP),
    "the-tray-has-no-mark": ([(MAIN, "phase == Phase::Stopped || need.is_some()", "phase == Phase::Stopped")], TRAY, APP),
    "the-tray-keeps-its-words": ([(MAIN, "need.as_deref().unwrap_or(label(phase))", "label(phase)")], TRAY, APP),
    "the-need-covers-the-pause": ([(MAIN, "need.filter(|_| names_the_need(phase))", "need.filter(|_| names_the_need(phase) || phase == Phase::Paused)")], TRAY, APP),
    "the-entry-opens-the-app-alone": ([(MAIN, "phase if names_the_need(phase) && app", "phase if phase == Phase::Paused && app")], TRAY, APP),
    "an-ended-service-keeps-its-numbers": ([(NOTICE, ".filter(Service::is_there)", "")], TRAY, SERVICE),
    "every-service-may-press": ([(NOTICE, ".sender(owner.as_str())?", ".sender(SERVICE)?")], TRAY, SERVICE),
    "a-refused-close-ends-the-change": ([(NOTICE, WITHDRAW, "if fine.iter().any(|account| service.withdraw(account).is_err()) { continue; }")], TRAY, SERVICE),
    "a-closed-notification-is-held": ([(NOTICE, "                shown.list().remove(&number);", "                let _ = number;")], TRAY, SERVICE),
    "the-notification-outlives-the-app": ([(MAIN, "            take_notices_back(app);\n", "")], TRAY, SERVICE),
    "a-late-focus-and-a-test-that-yields": ([LATE, (TRAY, 'desk.hide();\n    desk.drive("need b2=Home,c3=Club");', 'desk.yield_focus();\n    std::thread::sleep(Duration::from_secs(1));\n    desk.drive("need b2=Home,c3=Club");')], TRAY, SERVICE),
    "green: a-late-focus-and-a-test-that-hides": ([LATE, (TRAY, 'desk.hide();\n    desk.drive("need b2=Home,c3=Club");', 'desk.hide();\n    std::thread::sleep(Duration::from_secs(1));\n    desk.drive("need b2=Home,c3=Club");')], TRAY, SERVICE),
    "quit-waits-for-the-service": ([(MAIN, "ended.recv_timeout(Duration::from_secs(1))", "ended.recv()")], TRAY, APP),
    "the-keyring-is-not-awaited": ([(E, "Stream.merge(Stream.merge(registry.changes, recipes.changes), Stream.fromEffect(opened))", "Stream.merge(registry.changes, recipes.changes)")], T, "once the keyring opens"),
    "a-link-breaks-the-toast": ([(TOAST, "escaped(&need.link)", "need.link")], TOAST, WORDS),
    "a-title-breaks-the-toast": ([(TOAST, "escaped(&need.title)", "need.title")], TOAST, WORDS),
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
