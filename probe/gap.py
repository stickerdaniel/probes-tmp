"""usage: gap.py <log directory> <plain|noerr|seen|ask> <rounds> <gap,...>  closes the last page of a second profile while the site holds a send_message, waits the gap in ms, opens the next window and records when Profile 1 releases its files"""
import json, os, subprocess, sys
from collections import defaultdict
from pathlib import Path
S = Path(sys.argv[1]).resolve() / f'gap-{sys.argv[2]}'; S.mkdir(parents=True, exist_ok=True)
way, rounds, gaps = sys.argv[2], int(sys.argv[3]), sys.argv[4].split(',')
BR, L, V = Path('apps/engine/test/browsers.ts'), Path('apps/engine/src/lease.ts'), Path('packages/browser/supervisor.ts')
saved = {f: f.read_bytes() for f in (BR, L, V)}
def edit(f, *pairs):
    text = saved[f].decode()
    for a, b in pairs:
        assert text.count(a) == 1, (text.count(a), a)
        text = text.replace(a, b)
    f.write_bytes(text.encode())
anchor = '  test("a send_message that the site holds while the window of a needs a new Chrome gets'
probe = '''  test("PROBE a window after the last page of a second profile", async () => {
    await using([enrolled("a")], async (engine, site) => {
      const { close, signedIn } = await otherProfileIn(engine, site);
      const reader = signedIn.generation;
      await closedPage(signedIn);
      const hold = await Effect.runPromise(site.hold("send", "before"));
      const sent = engine.send();
      await Effect.runPromise(hold.reached);
      const mark: Record<string, unknown> = {};
      const since = Date.now();
      Reflect.set(globalThis, "gapMark", (name: string) => (mark[name] ??= Date.now() - since));
      const ran = async (...command: Array<string>) => {
        const child = Bun.spawn(command, { stdout: "pipe", stderr: "pipe" });
        const stop = setTimeout(() => child.kill(), 8_000);
        const text = (await new Response(child.stdout).text()) + (await new Response(child.stderr).text());
        clearTimeout(stop);
        return text.trim();
      };
      const files: Array<[number, number]> = [];
      let watching = true;
      void (async () => {
        while (watching && alive(reader.pid) && Date.now() - since < 12_000) {
          const at = Date.now() - since;
          const open = (await ran("lsof", "-n", "-P", "-a", "-p", String(reader.pid), "-Fn")).split("\\n").filter((line) => line.includes("/Profile 1/")).length;
          if (files.at(-1)?.[1] !== open) files.push([at, open]);
        }
      })();
      void (async () => {
        while (watching && alive(reader.pid)) {
          const state = await Promise.race([Effect.runPromise(reader.chrome.call("Browser.getVersion", {})).then(() => "answers", () => "ended"), Bun.sleep(1_500).then(() => "silent")]);
          if (state === "ended") return;
          if (state === "silent") {
            mark["silent"] = Date.now() - since - 1_500;
            mark["alert"] = await ran("osascript", "-e", `tell application "System Events" to tell (first process whose unix id is ${reader.pid}) to get {subrole, value of static texts} of windows`);
            return;
          }
          await Bun.sleep(20);
        }
      })();
      void Effect.runPromise(reader.chrome.stopped).then(({ step }) => { mark["step"] = step; mark["ended"] = Date.now() - since; });
      await close();
      mark["closed"] = Date.now() - since;
      await Bun.sleep(Number(process.env["GAP"]));
      const opening = engine.window("a", site.origin);
      await Bun.sleep(3_000);
      await Effect.runPromise(hold.release);
      const answer = await sent;
      mark["call ends"] = Date.now() - since;
      const { refused, close: shut } = await opening;
      mark["opened"] = Date.now() - since;
      watching = false;
      await shut();
      console.log("RECORD", JSON.stringify({ gap: Number(process.env["GAP"]), ...mark, files, refused, ...(await sentOf(engine, site, answer)), next: await engine.whoami() }));
    });
  }, 240_000);

  const secondProfileOpens = async (engine: AccountEngine, site: FixtureSite["Service"], reader: Watched) => {
    const { executable } = await Effect.runPromise(locate);
    const known = await pagesIn(reader);
    children.push(Bun.spawn([executable, `--user-data-dir=${accountLayout(engine.root, "a").profile}`, "--profile-directory=Profile 1", "--no-first-run", "--no-default-browser-check", `${site.origin}/next`], { stdin: "ignore", stdout: "ignore", stderr: "ignore" }));
    const added = async () => (await pagesIn(reader)).find((targetId) => !known.includes(targetId));
    await settles(async () => (await added()) !== undefined, "The window of the second profile");
    return (await added()) ?? "";
  };

  const windowAfter = async (engine: AccountEngine & ReturnType<typeof windowsOver>, site: FixtureSite["Service"], reader: Watched, what: string, mark: Record<string, unknown>) => {
    const { refused, close } = await engine.window("a", site.origin);
    const signedIn = engine.signInPage();
    await sessionInWindow(site, signedIn);
    const during = await engine.whoami();
    await close();
    console.log("RECORD", JSON.stringify({ what, ...mark, refused, successor: signedIn.generation.pid !== reader.pid, during, next: await engine.whoami() }));
  };

  for (const what of ["closed", "still open"])
    test(`PROBE a second profile that opens with no sign-in window, ${what}`, async () => {
      await using([enrolled("a")], async (engine, site) => {
        await engine.whoami();
        const mark: Record<string, unknown> = {};
        Reflect.set(globalThis, "gapMark", (name: string) => (mark[name] ??= true));
        const reader = lastOf(engine.watch.watched());
        const page = await secondProfileOpens(engine, site, reader);
        if (what === "closed") await closedPage({ generation: reader, page });
        await Bun.sleep(4_000);
        await windowAfter(engine, site, reader, what, mark);
      });
    }, 240_000);

  test("PROBE a second ordinary window with one profile", async () => {
    await using([enrolled("a")], async (engine, site) => {
      const { close, signedIn } = await windowInReadChrome(engine, site);
      await close();
      const mark: Record<string, unknown> = {};
      Reflect.set(globalThis, "gapMark", (name: string) => (mark[name] ??= true));
      await windowAfter(engine, site, signedIn.generation, "ordinary", mark);
    });
  }, 240_000);

  test("PROBE a second profile that opens between the question and the command", async () => {
    await using([enrolled("a")], async (engine, site) => {
      await engine.whoami();
      const reader = lastOf(engine.watch.watched());
      const mark: Record<string, unknown> = {};
      Reflect.set(globalThis, "gapMark", (name: string) => (mark[name] ??= true));
      Reflect.set(globalThis, "gapBetween", async () => {
        Reflect.deleteProperty(globalThis, "gapBetween");
        mark["opened between"] = (await secondProfileOpens(engine, site, reader)) !== "";
      });
      await windowAfter(engine, site, reader, "between", mark);
    });
  }, 240_000);

'''
create = '    const { targetId } = yield* Effect.flatMap(chrome.call("Target.createTarget", { url: `${origin}/`, newWindow: true,'
mark = '    yield* Effect.sync(() => Reflect.get(globalThis, "gapMark")?.("command out"));\n'
ask = '''    if (context !== undefined) {
      const contexts = yield* chrome.call("Target.getBrowserContexts", {});
      const named = Reflect.get(Object(contexts), "defaultBrowserContextId");
      if (named !== context) yield* Effect.sync(() => Reflect.get(globalThis, "gapMark")?.(named === undefined ? "no profile named" : "other profile named"));
      if (named !== context) return yield* new RefusedByProbe({ method: "Target.createTarget", detail: "another profile was used last" });
      yield* Effect.sync(() => Reflect.get(globalThis, "gapMark")?.("own profile named"));
      yield* Effect.promise(async () => Reflect.get(globalThis, "gapBetween")?.());
    }
'''
IMPORT = 'import { Refused as RefusedByProbe } from "../../../packages/browser/errors.ts";\n'
lost = '          if (event.method === "Target.targetDestroyed" && isDestroyed(event.params) && tabs.has(event.params.targetId))'
seen = '''          const created = event.method === "Target.targetCreated" ? Object(Reflect.get(Object(event.params), "targetInfo")) : {};
          if (Reflect.get(created, "type") === "page") {
            const known = contextsSeen.get(chrome) ?? new Set<string>();
            contextsSeen.set(chrome, known.add(String(Reflect.get(created, "browserContextId"))));
          }
'''
skip = '''    if (context !== undefined && [...(contextsSeen.get(chrome) ?? [])].some((known) => known !== context)) {
      yield* Effect.sync(() => Reflect.get(globalThis, "gapMark")?.("attempt skipped"));
      return yield* new RefusedByProbe({ method: "Target.createTarget", detail: "a page of another profile was seen" });
    }
'''
found = defaultdict(list)
try:
    edit(BR, (anchor, probe + anchor))
    pairs = [(create, {'ask': ask, 'seen': skip}.get(way, '') + mark + create)]
    if way == 'ask': pairs.append(('const signInPage = ', IMPORT + 'const signInPage = '))
    if way == 'seen': pairs += [('const lostTab = ', IMPORT + 'const contextsSeen = new WeakMap<Generation, Set<string>>();\nconst lostTab = '), (lost, seen + lost)]
    edit(L, *pairs)
    edit(V, ('  "--no-first-run",\n', '  "--no-first-run",\n  "--enable-logging",\n' + ('  "--noerrdialogs",\n' if way == 'noerr' else '')), ('{ BREAKPAD_DUMP_LOCATION: crashDumps }', '{ BREAKPAD_DUMP_LOCATION: crashDumps, CHROME_LOG_FILE: path.join(process.env["GAP_LOGS"] ?? "/tmp", `chrome-${Date.now()}.log`) }'))
    for n in range(rounds):
        for gap in gaps:
            logs = S / f'chrome-{gap}-{n}'; logs.mkdir()
            r = subprocess.run(['bun', 'test', '--timeout', '240000', f'./{BR}', '-t', 'PROBE a window after'], capture_output=True, text=True, env={**os.environ, 'GAP': gap, 'GAP_LOGS': str(logs)})
            out = r.stdout + r.stderr
            with open(S / 'gap.log', 'a') as log: log.write(f'##### {n} {gap}\n{out}\n')
            line = next((x for x in out.splitlines() if x.startswith('RECORD')), None)
            print(n, gap, line or 'NO RECORD ' + ' / '.join(x for x in out.splitlines() if 'error' in x.lower())[:600], flush=True)
            errors = [x[:230] for f in logs.iterdir() for x in f.read_text(errors='replace').splitlines() if 'ERROR' in x and 'devtools_pipe' not in x or 'currently in use' in x]
            if errors: print('  chrome:', *errors, sep='\n    ', flush=True)
            if line: found[gap].append({**json.loads(line[7:]), 'errors': len(errors)})
    for name in ('PROBE a second profile that opens with no sign-in window', 'PROBE a second ordinary window', *(['PROBE a second profile that opens between'] if way == 'ask' else []), 'after a second Chrome profile was used last', 'after the page of a second Chrome profile closed before'):
        if way == 'seen': text = BR.read_text(); BR.write_text(text.replace('successor: false, answer: { id: "a" } });', 'successor: true, answer: { id: "a" } });'))
        for n in range(3):
            r = subprocess.run(['bun', 'test', '--timeout', '240000', f'./{BR}', '-t', name], capture_output=True, text=True, env={**os.environ, 'GAP_LOGS': '/tmp'})
            out = r.stdout + r.stderr
            with open(S / 'gap.log', 'a') as log: log.write(f'##### {name} {n}\n{out}\n')
            print(name, n, 'exit', r.returncode, *[x[:300] for x in out.splitlines() if x.startswith(('RECORD', '+ ', '- '))], sep=' | ', flush=True)
finally:
    for f, raw in saved.items(): f.write_bytes(raw)
    for gap, all in found.items():
        print('SUM', way, 'gap', gap, 'rounds', len(all), 'silent', sum('silent' in x for x in all), 'alert', sum('Something went wrong' in x.get('alert', '') for x in all), 'rounds with Chrome errors', sum(x['errors'] > 0 for x in all), 'loaded again', sum(any(b[1] > 0 for a, b in zip(x['files'], x['files'][1:]) if a[1] == 0) for x in all), 'step 3', sum(x.get('step') == 3 for x in all), 'committed', sum(x['outcomes'] == ['committed'] for x in all), 'reads a', sum(x['next'] == {'id': 'a'} for x in all), 'command after close', [x.get('command out', x.get('attempt skipped', 0)) - x['closed'] for x in all], flush=True)
sys.exit(rounds > 0 and not found)
