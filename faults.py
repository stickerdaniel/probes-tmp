import os, re, subprocess, sys, time

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
shard, shards = (int(part) for part in next((arg for arg in sys.argv[1:] if "/" in arg), "1/1").split("/"))
only = next((arg.split("=")[1].split(",") for arg in sys.argv if arg.startswith("--only=")), None)

E = "apps/desktop/src/effect/"
DIALOG = E + "assistant-connect.ts"
RUN = E + "assistant-connect-run.ts"
SCREEN = E + "assistant-connect-screen.ts"
SHARED = E + "assistant-dialog.ts"
END = E + "assistant-disconnect.ts"
ENDRUN = E + "assistant-disconnect-run.ts"
ENDSCREEN = E + "assistant-disconnect-screen.ts"
REPORTS = "packages/actions/reports.ts"
PROGRAMS = E + "assistant-programs.ts"
SITES = E + "assistant-sites.ts"
STATE = E + "assistant-state.ts"
APP = E + "App.ts"
LIST = E + "pages/Assistants.ts"
PAGE = E + "pages/Assistant.ts"
CATALOG = E + "catalog.ts"
KIT = E + "ui/dialog.ts"
LINES = E + "pages/lines.ts"
CLIENTS = "packages/actions/clients.ts"
ACTIONS = "apps/engine/src/actions.ts"
ERRORS = "packages/contracts/errors.ts"

UNIT = "bun test --timeout 30000 ./apps/desktop/src/effect/assistant-state.test.ts ./apps/desktop/src/effect/assistant-connect-screen.test.ts ./apps/desktop/src/effect/assistant-disconnect-screen.test.ts ./packages/actions/clients.test.ts"
REPORT = "bun test --timeout 30000 ./packages/actions/reports.test.ts"
BUNDLE = "bun test --timeout 60000 ./apps/engine/src/clients/bundle.test.ts"
FULL = "bun test --timeout 60000 ./apps/engine/src/clients/full-disk.test.ts"
CONNECT = "bun test --timeout 60000 ./apps/engine/src/client-connect.test.ts"
ENGINE = "bun test --timeout 60000 ./apps/engine/src/client-connect.test.ts ./packages/contracts/errors.test.ts"


CONFIG = "apps/engine/src/clients/configurator.ts"
MAKE = "apps/engine/src/clients/bundle.ts"
PROFILES = "apps/engine/src/profiles.ts"


def ui(title, project="chromium"):
    return ("ui", title, project)


def real(title):
    return ("real", title, "")


faults = {
    "the-file-is-open-for-others": (BUNDLE, [(MAKE, "mode: 0o700", "mode: 0o755")]),
    "the-file-has-no-installation": (BUNDLE, [(CONFIG, "bundleOf(wanted.launch, system)", "bundleOf({ ...wanted.launch, args: wanted.launch.args.slice(0, 2) }, system)")]),
    "a-bad-checksum": (BUNDLE, [(MAKE, "Bun.hash.crc32(content)", "Bun.hash.crc32(title)")]),
    "a-crash-blocks-the-next-file": (BUNDLE, [(MAKE, "recursive: true, mode: 0o700 });\n        fs.rmSync(next, { force: true });", "recursive: true, mode: 0o700 });")]),
    "the-old-file-stays": (BUNDLE, [(MAKE, "fs.renameSync(next, file);", "if (!fs.existsSync(file)) fs.renameSync(next, file);")]),
    "no-test-of-the-program": (BUNDLE, [(CONFIG, "yield* observedBy(id, preparedBy(ready, wanted));\n      const written", "yield* ready;\n      const written")]),
    "the-file-outlives-a-disconnect": (BUNDLE, [(CONFIG, "if (hasExtensions(client)) yield* dropBundle(settings.bundle);", "")]),
    "the-extension-is-not-seen": (BUNDLE, [(CONFIG, "const entry = decoded?.entry ?? (yield* entryElsewhere(client, (held) => Effect.map(profileFor(held), Option.exists(({ disconnected }) => disconnected !== true))));", "const entry = decoded?.entry;")]),
    "only-the-first-place-is-read": (BUNDLE, [(CONFIG, "...extensions.flatMap((place)", "...extensions.slice(0, 1).flatMap((place)")]),
    "an-extension-of-another-installation-counts": (BUNDLE, [(CONFIG, "return left === undefined || left === here ? yield*", "return left !== null ? yield*")]),
    "a-disconnect-forgets-the-extension": (BUNDLE, [(CONFIG, "if (ours !== undefined) return { ...managed(", "if (held.length > 99 && ours !== undefined) return { ...managed(")]),
    "a-removed-entry-hides-the-extension": (BUNDLE, [(CONFIG, 'if (success !== undefined && success.state !== "removed" && ', 'if (success !== undefined && ')]),
    "an-installed-extension-is-made-again": (BUNDLE, [(CONFIG, "if (held !== undefined) return", "if (held === null) return")]),
    "a-broken-extension-stops-the-connect": (BUNDLE, [(CONFIG, "const held = (yield* elsewhereIn(client)).find(", "if ((yield* elsewhereIn(client)).some(({ entry }) => entry === undefined)) return yield* settle(id, \"changed\", Effect.fail(uncertain.unreadable));\n      const held = (yield* elsewhereIn(client)).find(")]),
    "the-settings-hide-the-extension": (BUNDLE, [(CONFIG, "[Option.getOrUndefined(written), ...held.map(({ entry }) => entry)]", "[Option.getOrUndefined(written) ?? held[0]?.entry]")]),
    "a-place-that-cannot-be-read-is-not-told": (BUNDLE, [(CONFIG, "Option.isNone(written) || held.some(({ entry }) => entry === undefined)", "Option.isNone(written)")]),
    "an-unreadable-place-hides-the-readable-one": (BUNDLE, [(CONFIG, "return found === undefined && entries.includes(undefined)", "return entries.includes(undefined)")]),
    "an-unsure-place-beside-ours-is-not-told": (BUNDLE, [(CONFIG, "const beside = left === undefined ? {} : { alsoLeft: left };", "const beside = {};")]),
    "an-unreadable-place-reads-as-changed": (BUNDLE, [(CONFIG, '(entry === undefined ? "unreadable" : "changed")', '"changed"')]),
    "a-changed-settings-entry-hides-our-extension": (BUNDLE, [(CONFIG, 'if (Result.isFailure(undone) && here === "failed") return', "if (Result.isFailure(undone)) return")]),
    "a-half-file-stays-after-a-disconnect": (BUNDLE, [(MAKE, "Effect.forEach([file, nextOf(file)], ", "Effect.forEach([file], ")]),
    "a-failed-write-says-install-it": (BUNDLE, [(CONFIG, 'if (written._tag === "Failed") return', 'if (written._tag === "Failed" && id === "") return')]),
    "a-failed-write-keeps-the-claim": (BUNDLE, [(CONFIG, 'return yield* settle(id, "bundle_failed", Effect.fail<CatalogError>({ _tag: "NotSaved" }));', 'return yield* Effect.fail<CatalogError>({ _tag: "NotSaved" });')]),
    "a-silent-program-keeps-the-claim": (BUNDLE, [(CONFIG, "yield* observedBy(id, preparedBy(ready, wanted));\n      const written", "yield* preparedBy(ready, wanted);\n      const written")]),
    "a-full-disk-reads-as-not-saved": (FULL, [(CONFIG, 'return yield* settle(id, "storage_full", Effect.fail(written));\n      if (written._tag === "Failed")', 'return yield* settle(id, "storage_full", Effect.fail<CatalogError>({ _tag: "NotSaved" }));\n      if (written._tag === "Failed")')]),
    "a-full-disk-leaves-a-half-file": (FULL, [(MAKE, "        fs.rmSync(next, { force: true });\n      } catch", "      } catch")]),
    "a-closed-profile-hides-the-open-one": (BUNDLE, [(CONFIG, "yield* Effect.filter(ours, isOpen);", "ours;")]),
    "the-command-line-hides-the-other-entry": (REPORT, [(REPORTS, '"alsoLeft" in result && result.alsoLeft !== undefined ?', '"alsoLeft" in result && name === "" && result.alsoLeft !== undefined ?')]),
    "an-unfinished-disconnect-hides-the-other-entry": (BUNDLE, [(CONFIG, "return { ...success, ...beside };", 'return success.state === "unresolved" ? success : { ...success, ...beside };')]),
    "changed-counts-more-than-unreadable": (BUNDLE, [(CONFIG, '(["unreadable", "changed"] as const).find(', '(["changed", "unreadable"] as const).find(')]),
    "a-changed-settings-entry-hides-an-unreadable-place": (BUNDLE, [(CONFIG, "left === undefined || left === here ?", "left === undefined || here !== undefined ?")]),
    "a-failed-removal-names-the-extension": (FULL, [(CONFIG, 'if (Result.isFailure(undone) && here === "failed") return yield* Effect.fail(undone.failure);', "")]),
    "msix-beside-ours-is-not-told": (CONNECT, [(CONFIG, "const beside = left === undefined ? {} : { alsoLeft: left };", "const beside = {};")]),
    "msix-is-not-read": (CONNECT, [(CONFIG, "...readOnly.flatMap((place)", "...readOnly.slice(1).flatMap((place)")]),
    "msix-unreadable-is-not-told": (CONNECT, [(CONFIG, 'if (decoded._tag === "Invalid") return [undefined];', 'if (decoded._tag === "Invalid") return [];')]),
    "msix-another-program-counts": (CONNECT, [(CONFIG, "return profileOf(entry) !== undefined && (named", "return (named")]),
    "msix-a-mark-at-the-start-stops-it": (CONNECT, [(CONFIG, 'text.replace(/^\\uFEFF/u, "")', "text")]),
    "msix-a-comment-stops-it": (CONNECT, [(CONFIG, "decodeLoosely(client.format, text.replace", "decodeDocument(client.format, text.replace")]),
    "only-the-first-profile-of-a-program-ends": (CONNECT, [(PROFILES, "unionOf(given, entries[program] ?? [])", "unionOf(given, (entries[program] ?? []).slice(0, 1))")]),
    "the-command-line-names-no-file": (REPORT, [(REPORTS, 'if (reason === "extension") return', 'if (name === "") return')]),
    "the-command-line-forgets-the-extension": (REPORT, [(REPORTS, 'if (result.reason === "extension") return', 'if (name === "") return')]),
    "the-app-blames-a-settings-folder": (UNIT, [(SCREEN, "silent: !isExtension(result) && ", "silent: ")]),
    "the-app-does-not-open-claude": (ui("opens the file in Claude"), [(RUN, "isExtension(result) ? yield* openBundleInClaude : null", "isExtension(result) ? true : null")]),
    "the-app-says-restart-claude": (ui("opens the file in Claude"), [(DIALOG, "added: isExtension(result) ? asksNow : [", "added: [")]),
    "open-again-does-nothing": (ui("opens the file in Claude"), [(DIALOG, "ClickedOpenAgain: () => $.evolve({}).run(HandBundle.make().pipe(Command.asNoop))", "ClickedOpenAgain: () => $")]),
    "the-steps-stay-hidden": (ui("shows the steps and the file on request"), [(DIALOG, 'h.div.class("px-3 py-2.5").children(steps)', "null")]),
    "the-file-button-opens-claude": (ui("shows the steps and the file on request"), [(DIALOG, "ClickedShowFile: () => $.evolve({}).run(ShowBundle", "ClickedShowFile: () => $.evolve({}).run(HandBundle")]),
    "a-failed-start-reads-as-open": (ui("shows the steps and the file at once"), [(DIALOG, "handed === true ? copy.asks(name) : copy.unopened(name)", "copy.asks(name)")]),
    "the-app-hides-the-other-entry": (ui("keeps the step for the extension, and promises"), [(ENDSCREEN, "(left.beside !== null || unsure.has(left.entry))", "unsure.has(left.entry)")]),
    "the-app-hides-it-after-an-unfinished-change": (ui("promises no end of all access when the change did not finish"), [(ENDSCREEN, "entry: seenAs[result.observed], beside: result.alsoLeft ?? null", "entry: seenAs[result.observed], beside: null")]),
    "the-app-does-not-say-what-else-is-left": (ui("keeps the step for the extension, and promises"), [(END, "...(beside === null ? [] : [[copy.left, copy.leftText[beside](name)] as const]),", "")]),
    "the-disconnect-names-a-file": (ui("names the extension that is still"), [(END, 'entry === "extension" ? copy.uninstall(name) : ', "")]),
}


def sh(cmd):
    return subprocess.run([r"C:\Program Files\Git\bin\bash.exe" if os.name == "nt" else "bash", "-c", cmd], capture_output=True, text=True, encoding="utf-8", errors="replace")


def read(path):
    return open(path, encoding="utf-8", newline="").read()


if os.name != "nt" and not dry:
    for name in [name for name in faults if name.startswith("msix-") or name in ("only-the-first-place-is-read", "an-unreadable-place-hides-the-readable-one", "a-closed-profile-hides-the-open-one")]:
        faults.pop(name)


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


wrong = [(name, path, read(path).count(old)) for name, (_, edits) in faults.items() for path, old, _ in edits if read(path).count(old) != 1]
if wrong:
    print("These faults do not hit exactly one place:", *wrong, sep="\n  ")
    sys.exit(1)
if dry:
    kinds = ["unit" if isinstance(test, str) else test[0] for test, _ in faults.values()]
    print(f"{len(faults)} faults, each hits one place:", {kind: kinds.count(kind) for kind in set(kinds)})
    sys.exit(0)

kind = sys.argv[1]


def command(test):
    if isinstance(test, str):
        return test
    where, title, project = test
    quoted = "'" + title.replace("'", "'\\''") + "'"
    if where == "ui":
        return f"cd apps/desktop && bunx playwright test --project={project} --workers=4 --max-failures=4 assistant -g {quoted}"
    return "xvfb-run -a -s '-screen 0 1280x1024x24 -noreset' bash -c \"openbox 2>/dev/null & until xprop -root _NET_SUPPORTING_WM_CHECK | grep -q 'window id'; do sleep 0.1; done; cd apps/desktop && bunx playwright test --config e2e/interface/playwright.config.ts --workers=4 cases/assistants -g '" + title + "'\""


def red(output):
    unit = re.findall(r"^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$", output, re.M)
    browser = re.findall(r"^\s+\d+\) (?:\[[a-z-]+\] › )?(.*?)\s*[─ ]*$", output, re.M)
    return sorted(set(unit + browser))


mine = [(name, fault) for name, fault in faults.items() if ("unit" if isinstance(fault[0], str) else fault[0][0]) == kind and (only is None or name in only)][shard - 1 :: shards]
missed = []
for test in dict.fromkeys(fault[0] for _, fault in mine):
    control = sh(command(test))
    text = control.stdout + control.stderr
    ran = re.search(r"^\s*([1-9]\d*) (?:pass|passed)\b", text, re.M)
    print("control", control.returncode, test if isinstance(test, tuple) else "unit", ran.group(0).strip() if ran else "NONE", red(text), flush=True)
    if control.returncode != 0 or not ran:
        missed.append(f"control {test}")
        print(text[-3000:], flush=True)
for name, (test, edits) in mine:
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    began = time.monotonic()
    run = sh(command(test))
    for path, text in before.items():
        write(path, text)
    text = run.stdout + run.stderr
    tests = red(text)
    print(f"{name}: exit {run.returncode}, {len(tests)} red, {time.monotonic() - began:.0f} s", *[f"\n    {line}" for line in tests], flush=True)
    if run.returncode == 0 or not tests:
        missed.append(name)
        print(text[-3000:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
