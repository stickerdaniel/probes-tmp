"""usage: faults.py <checkout> <log directory> [fault...]  runs the baseline, then plants each fault once"""
import os, re, subprocess, sys
from pathlib import Path
W, S = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
S.mkdir(parents=True, exist_ok=True)
L, V, X, BR = 'apps/engine/src/lease.ts', 'packages/browser/supervisor.ts', 'packages/browser/executor.ts', './apps/engine/test/browsers.ts'
ONE, SIGN, ANON, READ, POPUP, PERSON, DIES, LOST, WRITE = 'shows one window of a', 'a sign-in in the window of a', 'refuses the window of the anonymous', 'a read of a during', 'opens its sign-in as a popup', 'a person who signs in', 'a Chrome that dies', 'a tab of a that is closed between', 'a send_message of a whose tab closes'
launch = '            const chrome = yield* launchedIn(scope, account, "userDesktop", false);\n'
kill = '            yield* Scope.addFinalizer(scope, Effect.sync(() => process.kill(process.platform === "win32" ? chrome.pid : -chrome.pid, "SIGKILL")));\n'
last = 'if (Option.isSome(pages) && pages.value.length === 0) return yield* end("personClosed");'
LASTS, OLD, HELD = 'a sign-in without expiry', 'a second tab that was open', 'a held file among the old tabs'
reads = '            if (!anonymous && tabPlace.place === "ownDesktop") yield* keepSignIn(chrome, account, own, true);\n'
step = 'prepared(account, tabPlace.place) : Effect.void'
unset = [(L, reads, ''), (L, step, 'Effect.void : Effect.void')]
removal = '    if (keepsSignIn) yield* removeSessions(layout);\n'
guard = 'if (windows.has(account) && readable(account) === undefined) return Effect.fail(new SessionUnavailable({ account }));'
cached = 'if (windows.has(account) && readable(account) === undefined) { const kept = Deferred.makeUnsafe<Chrome, LeaseFailure>(); chromes.set(account, kept); return Effect.andThen(Deferred.fail(kept, new SessionUnavailable({ account })), Deferred.await(kept)); }'
death = '    yield* Effect.forkScoped(Effect.andThen(chrome.ended, end("chromeEnded")));\n'
only = '          if (event.method !== "Target.targetDestroyed") continue;\n'
handle = 'return { ended: Deferred.await(ended), raise: Effect.flatMap(Deferred.isDone(ended), (done) => (done ? Effect.void : raise)) };'
F = {
    'f-window-outlives-scope': ([(L, '            Effect.forkIn(held),\n            Effect.flatMap(Fiber.join),\n', '')], 'a scope that closes before'),
    'f-end-cut': ([(L, 'Effect.andThen(chrome.idle, chrome.end)', 'Effect.andThen(chrome.idle, Effect.forkIn(chrome.end, lifetime))')], 'that the caller cancels after the Chrome that reads'),
    'f-idle-cuts': ([(L, 'Effect.andThen(chrome.idle, chrome.end)', 'Effect.andThen(Effect.andThen(Effect.sync(() => live.delete(account)), chrome.idle), chrome.end)')], 'that the caller cancels while it waits'),
    'f-refusal-cuts': ([(L, 'Effect.andThen(chrome.idle, chrome.end)', 'chrome.end')], 'that the site holds while the window'),
    'f-wait-prepare': ([(L, 'prepare: (request) => ending(executor.prepare(request))', 'prepare: (request) => running.withPermit(ending(executor.prepare(request)))')], 'still in preparation'),
    'f-raise-out': ([(L, handle, 'return { ended: Deferred.await(ended), raise: Effect.void };')], 'raise brings the window of a'),
    'f-raise-main': ([(L, 'Arr.last(pages)', 'Arr.head(pages)')], 'raise brings the sign-in popup'),
    'f-read-raises': ([(L, handle, 'raises.set(account, raise);\n          ' + handle), (L, '      const windows = new Map<string, Generation | undefined>();\n', '      const windows = new Map<string, Generation | undefined>();\n      const raises = new Map<string, Effect.Effect<void>>();\n'), (L, 'acquire: (origin) => Effect.flatMap(openChromeOf(account),', 'acquire: (origin) => Effect.flatMap(Effect.andThen(raises.get(account) ?? Effect.void, openChromeOf(account)),')], 'leave the window of b in front'),
    'f-signin-invisible': ([(L, launch, launch.replace('userDesktop', 'ownDesktop'))], ONE),
    'f-second-window': ([(L, '          if (windows.has(account)) return yield* new WindowOpen({ account });\n          const ended', '          const ended'), (L, '            if (windows.has(account)) return yield* new WindowOpen({ account });\n', '')], ONE),
    'f-window-left': ([(L, 'Effect.acquireRelease(claimed, (claim) => claim.close("scopeClosed"))', 'Effect.acquireRelease(claimed, () => Effect.void)')], ONE),
    'f-swap-kill': ([(L, launch, launch + kill)], SIGN),
    'f-other-profile': ([(L, '          const layout = accountLayout(data, account);\n          const { executable }', '          const layout = accountLayout(data, windows.has(account) ? `${account}-window` : account);\n          const { executable }')], SIGN),
    'f-anon-window': ([(L, '          if (anonymous) return yield* new NoSignIn({ account });\n', '')], ANON),
    'f-read-visible': ([(L, 'if (windows.has(account) && readable(account) === undefined) return', 'if (windows.has(`${account}-none`)) return')], READ),
    'f-popup-ends-window': ([(L, death, '    const shown = new Set<string>();\n' + death), (L, only, '          if (event.method === "Target.targetCreated" && isPageCreated(event.params)) shown.add(event.params.targetInfo.targetId);\n' + only), (L, last, 'if (Option.isSome(pages) && isDestroyed(event.params) && shown.has(event.params.targetId)) return yield* end("personClosed");')], POPUP),
    'f-person-unseen': ([(L, last, 'if (Option.isNone(pages)) return yield* end("personClosed");')], PERSON),
    'f-person-waits': ([(L, 'const end = (why: WindowEnd) => Effect.asVoid(Effect.forkIn(close(why), lifetime));', 'const end = (why: WindowEnd) => Effect.asVoid(Deferred.succeed(ended, why));')], PERSON),
    'f-death-as-person': ([(L, 'Effect.andThen(chrome.ended, end("chromeEnded"))', 'Effect.andThen(chrome.ended, end("personClosed"))')], DIES),
    'f-lost-tab-kept': ([(L, 'isDestroyed(event.params) && tabs.has(event.params.targetId)', 'isDestroyed(event.params) && tabs.has(`${event.params.targetId}-none`)')], LOST),
    'f-unavailable-cached': ([(L, guard, cached)], 'a tab of a that is closed while' if sys.platform == 'darwin' else READ),
    'f-session-lost': (unset + [(V, '  ...(keepsSignIn ? ["--restore-last-session"] : []),\n', '')], LASTS),
    'f-setting-out': (unset, LASTS),
    'f-setting-visible': ([(L, step, 'Effect.void : Effect.void'), (L, launch, launch + '            yield* keepSignIn(chrome, account, yield* ownPages, false);\n')], LASTS),
    'f-last-profile': ([(V, '  "--profile-directory=Default",\n', '')], 'a second Chrome profile that the person'),
    'f-old-tab': ([(V, removal, '')], OLD),
    'f-removal-ignored': ([(V, removal, '    if (keepsSignIn) yield* Effect.ignore(removeSessions(layout));\n')], HELD),
    'f-removal-cached': ([(L, 'if (Exit.isFailure(exit) && chromes.get(account) === made) chromes.delete(account);', ''), ('apps/engine/test/browsers.ts', '        await release();\n', '        await release();\n        console.log("RECORD folder", readdirSync(sessions), "mode", (statSync(sessions).mode & 0o777).toString(8), "rename", (() => { try { renameSync(path.join(sessions, "held"), path.join(sessions, "free")); renameSync(path.join(sessions, "free"), path.join(sessions, "held")); return "free"; } catch (cause) { return String(cause); } })());\n'), ('apps/engine/test/browsers.ts', 'readFileSync, rmSync,', 'readFileSync, renameSync, rmSync,')], HELD),
    'f-moved-tab-kept': ([(X, 'Effect.andThen(binding.moved ?? Effect.void, new OriginDenied({ operation }))', 'new OriginDenied({ operation })')], 'finds the tab of a on another origin|a tab of a that is moved to another origin'),
    'f-changed-tab-kept': ([(L, '(failure._tag === "SessionChanged" ? Effect.asVoid(Effect.forkIn(end, lifetime)) : Effect.void)', 'Effect.void')], 'a tab of a that is reloaded between'),
    'f-denied-ends': ([(L, '(failure._tag === "SessionChanged" ? Effect.asVoid', '(failure._tag === "SessionChanged" || failure._tag === "OriginDenied" ? Effect.asVoid')], 'for an address on another origin'),
    'f-start-loop': ([(L, '              Deferred.done(made, exit),\n', '              Effect.andThen(Deferred.done(made, exit), Exit.isFailure(exit) ? Effect.forkIn(Effect.suspend(() => chromeOf(account)), lifetime) : Effect.void),\n')], 'costs one start per whoami'),
    'f-no-retry': ([(V, 'const sessionsRemovedWithin = Duration.seconds(1);', 'const sessionsRemovedWithin = Duration.zero;')], HELD),
    'f-write-unsent': ([(X, '(carriesWrite ? unanswered(operation) : lost(account)(failure))', '(carriesWrite ? unavailable : lost(account)(failure))')], WRITE),
}

if sys.platform == 'darwin':
    F['f-raise-closed'] = ([(L, '(opened.size === 0 ? pagesOf(chrome) : Effect.succeed([...opened]))', 'Effect.succeed([...opened])')], 'raise brings a page to the front that was open')
    F['f-window-needs-read'] = ([(L, 'Option.getOrUndefined(yield* Effect.option(openChromeOf(account)))', 'yield* Effect.mapError(openChromeOf(account), () => unavailable)')], 'opens while the site sends the signed-out a')
    F['f-window-unclaimed'] = ([(L, 'windows.set(account, read?.generation);', 'if (read !== undefined) windows.set(account, read.generation);'), (L, launch, launch + '            windows.set(account, undefined);\n')], 'between the claim of the window')
    F['f-window-no-wait'] = ([(L, 'reading === undefined ? Option.none()', 'reading === undefined || read === undefined ? Option.none()')], 'a second one right after its failed start')
    F['f-window-profile'] = ([(L, 'signInPage(reader, origin, end, context)', 'signInPage(reader, origin, end)')], 'after a second Chrome profile was used last')
    F['f-other-profile'] = (F['f-other-profile'][0], 'a whoami in it ends with SessionUnavailable, and whoami returns a after the sign-in')
    BACK = 'after the page of a second Chrome profile closed before'
    F['f-window-profile-back'] = ([(L, 'signInPage(reader, origin, end, context)', 'signInPage(reader, origin, end)'), (BR, '      if (refused !== undefined) return { ended, refused };\n      const signedIn = engine.signInPage();\n      await sessionInWindow(site, signedIn);\n      await close();\n', '      if (refused !== undefined) return { ended, refused };\n      const signedIn = engine.signInPage();\n      for (const targetId of [reader.made[0], signedIn.page]) console.log("RECORD context", JSON.stringify(await Effect.runPromise(signedIn.generation.chrome.call("Target.getTargetInfo", { targetId }))));\n      await sessionInWindow(site, signedIn);\n      await close();\n')], BACK)
    F['f-window-always-new'] = ([(L, 'signInPage(reader, origin, end, context)', 'signInPage(reader, origin, end, opened++ > 0 ? "none" : context)'), (L, '      const windows = new Map<string, Generation | undefined>();\n', '      const windows = new Map<string, Generation | undefined>();\n      let opened = 0;\n')], BACK)
    F['f-window-blocks-others'] = ([(L, 'if (windows.has(account) && readable(account) === undefined) return', 'if (windows.size > 0 && readable(account) === undefined) return')], 'after a second Chrome profile was used last')
    F['f-read-ends-window'] = ([(L, 'Effect.suspend(() => (windows.get(account) === chrome ? Effect.void : retired))', 'retired')], 'a tab of a that is [a-z ]* while the window|a person who signs in as b|leaves the window of a open')
    F['f-window-refuses-read'] = ([(L, 'if (windows.has(account) && readable(account) === undefined) return', 'if (windows.has(account)) return')], READ)
    F['f-window-apart'] = ([(L, '    const { targetId } = yield* Effect.flatMap(chrome.call("Target.createTarget", { url: `${origin}/`, newWindow: true, ...(context === undefined ? {} : { browserContextId: context }) })', '    const apart = yield* Effect.flatMap(chrome.call("Target.createBrowserContext", {}), Schema.decodeUnknownEffect(Schema.Struct({ browserContextId: Schema.String })));\n    const { targetId } = yield* Effect.flatMap(chrome.call("Target.createTarget", { url: `${origin}/`, newWindow: true, ...apart })')], SIGN)
    F['f-window-unclosed'] = ([(L, '(!closed || live.get(account) !== read.generation)', '(live.get(account) !== read.generation)')], 'whose pages Chrome keeps open')

folder = 'if (!entry.isDirectory()) continue;'
removed = 'rmSync(path.join(profile, name), { recursive: true });'
SV = './packages/browser/supervisor.test.ts'
F['f-default-only'] = ([(V, folder, 'if (!entry.isDirectory() || entry.name !== "Default") continue;'), (V, 'const sessionFolders = ["Sessions", "Sessions_Encrypted"];', 'const sessionFolders = ["Sessions"];')], 'the old tabs of every profile folder are gone', SV)
follows = [(V, folder, 'if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;'), (V, removed, 'rmSync(require("node:fs").realpathSync(path.join(profile, name)), { recursive: true });')]
F['f-follows-link'] = (follows, 'a folder outside that a link beside|a sessions folder that is a link is gone', SV)
listing = '        for (const entry of readdirSync(layout.profile, { withFileTypes: true })) {\n'
F['f-linked-directory-kept'] = ([(V, listing, '        if (require("node:fs").lstatSync(layout.profile).isSymbolicLink()) return;\n' + listing)], 'a user data directory that is a link', SV)
if sys.platform != 'win32': F['f-unlisted-ignored'] = (F['f-removal-ignored'][0], 'a profile folder that cannot be listed', SV)
if sys.platform == 'darwin':
    F['f-window-kept'] = ([(L, '(yield* closedPages(read.generation))', '(yield* Effect.as(Effect.ignore(read.generation.call("Target.closeTarget", { targetId: firstPages.get(read.generation) ?? "" })), true))'), (L, '    const opened = new Set([targetId]);\n', '    const opened = new Set([targetId]);\n    firstPages.set(chrome, targetId);\n'), (L, 'const signInPage = (chrome: Generation,', 'const firstPages = new Map<Generation, string>();\n\nconst signInPage = (chrome: Generation,')], ONE)
    F['f-signin-hidden'] = ([(L, 'newWindow: true, ...(context', 'hidden: true, ...(context')], POPUP)
    F['f-error-dialogs'] = ([(V, '  ...(process.platform === "darwin" ? ["--noerrdialogs"] : []),\n', '')], 'after its History database was damaged')

ABORT = re.compile(r'did not happen within|timed out|ENOENT|EPERM|EBUSY|SyntaxError|ReferenceError|TypeError')
aborted = []

def run(name, test, file=BR):
    r = subprocess.run(['bun', 'test', '--timeout', '120000', file, '-t', test], cwd=W, capture_output=True, text=True, encoding='utf-8', errors='replace')
    out = r.stdout + r.stderr
    (S / f'{name}.log').write_text(out, encoding='utf-8')
    print('==', name, 'exit', r.returncode, flush=True)
    for line in out.splitlines():
        if line.startswith(('+ ', '- ', '(fail)', '(pass)')) or 'timed out' in line or line.startswith('error:'): print('  ', line[:240].encode('ascii', 'replace').decode(), flush=True)
    if name.startswith('f-') and ABORT.search(re.sub(r'\x1b\[[0-9;]*m', '', out)): aborted.append(name)
    return r.returncode

if sys.platform == 'win32': del F['f-read-raises']
if sys.platform == 'darwin':
    for name in ('f-signin-invisible', 'f-swap-kill', 'f-read-visible', 'f-person-waits', 'f-setting-out', 'f-setting-visible', 'f-window-profile-back'): del F[name]

base = run('base', 'the sign-in window of an account|a signed-in account whose tab goes away')
base |= run('base-supervisor', 'the start of a browser that keeps a sign-in', SV)
if sys.platform == 'darwin': base |= run('base-dialogs', 'after its History database was damaged')
green = []
for name in sys.argv[3:] or list(F):
    if name not in F:
        print('==', name, 'not on this system', flush=True)
        continue
    edits, test, *file = F[name]
    saved = {f: (W / f).read_bytes() for f, _, _ in edits}
    try:
        for f, a, b in edits:
            text = (W / f).read_bytes().decode().replace('\r\n', '\n')
            assert text.count(a) == 1, (name, text.count(a), a)
            (W / f).write_bytes(text.replace(a, b).encode())
        if run(name, test, *file) == 0: green.append(name)
    finally:
        for f, raw in saved.items(): (W / f).write_bytes(raw)
print('baseline exit:', base, 'faults green:', green or 'none', 'aborted:', aborted or 'none')
sys.exit(bool(base or green or aborted))
