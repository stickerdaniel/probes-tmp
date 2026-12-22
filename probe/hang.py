"""usage: hang.py <log directory> <ordinary rounds> <rounds>  asks the old Chrome for its version during the tests with a second profile, records everything about it when it stays silent, and stops after that round"""
import os, subprocess, sys
from pathlib import Path
S = Path(sys.argv[1]).resolve(); S.mkdir(parents=True, exist_ok=True)
BR, L, V = Path('apps/engine/test/browsers.ts'), Path('apps/engine/src/lease.ts'), Path('packages/browser/supervisor.ts')
saved = {f: f.read_bytes() for f in (BR, L, V)}
swift = '''import CoreGraphics
import Foundation
for case let window as [String: Any] in CGWindowListCopyWindowInfo([.optionAll], kCGNullWindowID)! as NSArray {
  let bounds = window["kCGWindowBounds"] as? [String: Any] ?? [:]
  print("pid=\\(window["kCGWindowOwnerPID"] ?? 0) owner=\\(window["kCGWindowOwnerName"] ?? "") name=\\(window["kCGWindowName"] ?? "") layer=\\(window["kCGWindowLayer"] ?? "") onscreen=\\(window["kCGWindowIsOnscreen"] ?? 0) alpha=\\(window["kCGWindowAlpha"] ?? "") x=\\(bounds["X"] ?? "") y=\\(bounds["Y"] ?? "") w=\\(bounds["Width"] ?? "") h=\\(bounds["Height"] ?? "")")
}
'''
(S / 'windows.swift').write_text(swift)
subprocess.run(['swiftc', str(S / 'windows.swift'), '-o', '/tmp/signin-windows'], check=True)
print('window list works:', len(subprocess.run(['/tmp/signin-windows'], capture_output=True, text=True).stdout.splitlines()), 'windows', flush=True)
ping = '''  const pinged = (watchedChrome: Watched, root: string) =>
    void (async () => {
      let answered = Date.now();
      for (;;) {
        const asked = Date.now();
        const state = await Promise.race([Effect.runPromise(watchedChrome.chrome.call("Browser.getVersion", {})).then(() => "answers", (cause) => `fails ${String(cause).slice(0, 80)}`), Bun.sleep(1_000).then(() => "silent")]);
        if (state === "answers") { answered = Date.now(); await Bun.sleep(50); continue; }
        console.log("RECORD", asked, "ping", state, "last answer", answered);
        if (state !== "silent") return;
        const to = (name: string) => `${process.env.HANG_OUT}/hang-${asked}-${name}`;
        const script = `tell application "System Events" to tell (first process whose unix id is ${watchedChrome.pid}) to get {name, subrole, position, size, value of static texts, name of buttons} of windows`;
        const ran = async (...command: Array<string>) => {
          const child = Bun.spawn(command, { stdout: "pipe", stderr: "pipe" });
          const stop = setTimeout(() => child.kill(), 8_000);
          const text = (await new Response(child.stdout).text()) + (await new Response(child.stderr).text());
          clearTimeout(stop);
          return text;
        };
        await Promise.all([
          ran("screencapture", "-x", to("screen.png")).then((text) => console.log("RECORD", Date.now(), "screenshot", JSON.stringify(text))),
          ran("/tmp/signin-windows").then((text) => Bun.write(to("windows.txt"), text)).then(() => console.log("RECORD", Date.now(), "window list")),
          ran("osascript", "-e", script).then((text) => console.log("RECORD", Date.now(), "alert", JSON.stringify(text))),
          ran("cp", "-R", accountLayout(root, "a").profile, to("profile")).then((text) => console.log("RECORD", Date.now(), "profile copied", JSON.stringify(text.slice(0, 300)))),
          ran("sudo", "sample", String(watchedChrome.pid), "2", "-file", to("sample.txt")).then(() => console.log("RECORD", Date.now(), "sample")),
        ]);
      }
    })();

'''
def edit(text, *pairs):
    for a, b in pairs:
        assert text.count(a) == 1, (text.count(a), a)
        text = text.replace(a, b)
    return text
COPY = '''      const copied = temporary("ownmcp-browsers-");
      Reflect.set(globalThis, "afterEnd", () => {
        Reflect.deleteProperty(globalThis, "afterEnd");
        const to = accountLayout(copied, "a").profile;
        mkdirSync(path.dirname(to), { recursive: true });
        const { exitCode } = Bun.spawnSync(["cp", "-cR", accountLayout(engine.root, "a").profile, to]);
        console.log("RECORD", Date.now(), "profile copied after the end", exitCode);
      });
'''
CLOSED = '''      await close();
      return { early, refused, successor, ...(await sentOf(engine, site, answer)) };
'''
AGAIN = '''      await close();
      console.log("RECORD", Date.now(), "the same engine reads", JSON.stringify(await engine.whoami()));
      await seedAccounts(copied, ["a"]);
      console.log("RECORD", Date.now(), "an engine starts on the copy");
      const again = await engineOn(copied, [enrolled("a")], signedInExceptA);
      console.log("RECORD", Date.now(), "the engine on the copy reads", JSON.stringify(await again.whoami()));
      await again.stop();
      return { early, refused, successor, ...(await sentOf(engine, site, answer)) };
'''
say = lambda what: f'console.log("RECORD", Date.now(), "{what}");\n'
t = edit(saved[BR].decode(),
    ('  const otherProfileUsedLast = async (', ping + '''  test("PROBE an ordinary read Chrome after a window without a second profile", async () => {
    await using([enrolled("a")], async (engine, site) => {
      const { close, signedIn } = await windowInReadChrome(engine, site);
      pinged(signedIn.generation, engine.root);
      ''' + say('window open') + '''      await closedPage(signedIn);
      await close();
      ''' + say('window closed') + '''      await engine.whoami();
      await Bun.sleep(4_000);
      ''' + say('engine stops') + '''    });
  }, 120_000);

  const otherProfileUsedLast = async ('''),
    ('''    const { close, signedIn } = await otherProfileIn(...opening);
    await closedPage(signedIn);
    await close();
    return signedIn.generation;
''', '''    const { close, signedIn } = await otherProfileIn(...opening);
    pinged(signedIn.generation, opening[0].root);
    ''' + say('second profile open') + '''    await closedPage(signedIn);
    ''' + say('sign-in page closed') + '''    await close();
    ''' + say('window closed') + '''    return signedIn.generation;
'''),
    ('''      const sent = engine.send();
      await Effect.runPromise(hold.reached);
      let open = false;
''', '''      const sent = engine.send();
      await Effect.runPromise(hold.reached);
      ''' + say('request at the site') + COPY + '''      let open = false;
'''),
    ('''      const early = open;
      await Effect.runPromise(hold.release);
''', '''      const early = open;
      await Effect.runPromise(hold.release);
      ''' + say('site releases') + '''      void sent.then(() => console.log("RECORD", Date.now(), "call ends"));
'''),
    (CLOSED, AGAIN))
l = edit(saved[L].decode(),
    ('              windows.set(account, undefined);\n', '              windows.set(account, undefined);\n              ' + say('Chrome refused')),
    ('Effect.andThen(chrome.idle, chrome.end)', 'Effect.andThen(Effect.andThen(chrome.idle, Effect.sync(() => console.log("RECORD", Date.now(), "requests over"))), Effect.andThen(chrome.end, Effect.sync(() => Reflect.get(globalThis, "afterEnd")?.())))'),
    ('write: (request) => running.withPermit(ending(executor.write(request)))', 'write: (request) => running.withPermit(Effect.onExit(ending(executor.write(request)), (exit) => Effect.sync(() => console.log("RECORD", Date.now(), "answer back from the page", exit._tag))))'))
v = edit(saved[V].decode(),
    ('  "--no-first-run",\n', '  "--no-first-run",\n  "--enable-logging",\n'),
    ('{ BREAKPAD_DUMP_LOCATION: crashDumps }', '{ BREAKPAD_DUMP_LOCATION: crashDumps, CHROME_LOG_FILE: path.join(process.env["HANG_LOGS"] ?? "/tmp", `chrome-${Date.now()}.log`) }'))
TESTS = {'ordinary': 'PROBE an ordinary read Chrome', 'unheld': 'after a second Chrome profile was used last', 'held': 'a send_message that the site holds while the window'}
rounds = [('ordinary', n) for n in range(int(sys.argv[2]))] + [('held', n) for n in range(int(sys.argv[3]))]
try:
    for f, text in ((BR, t), (L, l), (V, v)): f.write_bytes(text.encode())
    for name, n in rounds:
        logs = S / f'chrome-{name}-{n}'; logs.mkdir()
        r = subprocess.run(['bun', 'test', '--timeout', '120000', f'./{BR}', '-t', TESTS[name]], capture_output=True, text=True, env={**os.environ, 'HANG_OUT': str(S), 'HANG_LOGS': str(logs)})
        out = r.stdout + r.stderr
        with open(S / 'hang.log', 'a') as log: log.write(f'##### {name} {n}\n{out}\n')
        lines = [x for x in out.splitlines() if x.startswith('RECORD') or 'stopped at step' in x]
        if not any(x.startswith('RECORD') for x in lines): raise SystemExit(f'{name} {n} started no test:\n{out[:900]}')
        first = next(int(x.split()[1]) for x in lines if x.startswith('RECORD'))
        shown = lambda x: ' '.join(str(int(w) - first) if w.isdigit() and len(w) == 13 else w for w in x.split()[1:]) if x.startswith('RECORD') else x.split('chrome of ')[1]
        print(name, n, 'pass' if r.returncode == 0 else 'fail', '|', ' | '.join(map(shown, lines)), flush=True)
        if any('ping silent' in x for x in lines): break
finally:
    for f, raw in saved.items(): f.write_bytes(raw)
    for profile in S.glob('hang-*-profile'): subprocess.run(['tar', '-czf', f'{profile}.tar.gz', '-C', str(S), profile.name]), subprocess.run(['rm', '-rf', str(profile)])
