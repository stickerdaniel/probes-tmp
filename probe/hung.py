"""usage: hung.py <log directory> <plain|noerr> <rounds>  hangs the page of the sign-in window, closes it with the close button or Command-W of macOS and measures"""
import json, os, subprocess, sys
from pathlib import Path
S = Path(sys.argv[1]).resolve() / f'hung-{sys.argv[2]}'; S.mkdir(parents=True, exist_ok=True)
BR, V = Path('apps/engine/test/browsers.ts'), Path('packages/browser/supervisor.ts')
saved = {f: f.read_bytes() for f in (BR, V)}
anchor = '  test("a send_message that the site holds while the window of a needs a new Chrome gets'
probe = '''  test("PROBE a page that hangs in the sign-in window", async () => {
    await using([enrolled("a")], async (engine, site) => {
      const { page = "", way = "", wait = "", OUT = "" } = process.env;
      const { opened, close } = await engine.window("a", site.origin);
      if (opened === undefined) throw new Error("no window");
      const signedIn = engine.signInPage();
      const { pid, chrome } = signedIn.generation;
      await sessionInWindow(site, signedIn);
      await Effect.runPromise(opened.raise);
      const ran = async (...command: Array<string>) => {
        const child = Bun.spawn(command, { stdout: "pipe", stderr: "pipe" });
        const stop = setTimeout(() => child.kill(), 15_000);
        const text = (await new Response(child.stdout).text()) + (await new Response(child.stderr).text());
        clearTimeout(stop);
        return text.trim();
      };
      const told = (what: string) => ran("osascript", "-e", `tell application "System Events" to tell (first process whose unix id is ${pid}) to ${what}`);
      const windows = async () => (await ran("/tmp/signin-windows")).split("\\n").filter((line) => line.startsWith(`pid=${pid} `) && line.includes("onscreen=1")).map((line) => line.slice(line.indexOf("name=")));
      const seen: Record<string, unknown> = { page, way, wait };
      seen["front"] = await told("set frontmost to true");
      if (page === "handler") await evaluateIn(signedIn.generation, signedIn.page, `addEventListener("beforeunload", () => undefined)`);
      await evaluateIn(signedIn.generation, signedIn.page, `void setTimeout(() => { for (;;); }, 100)`);
      await Bun.sleep(1_000);
      seen["attached"] = JSON.stringify(await Effect.runPromise(chrome.call("Target.getTargets", { filter: [{}] }))).match(new RegExp(`"targetId":"${signedIn.page}"[^}]*?"attached":(true|false)`))?.[1];
      const reads = Promise.race([engine.whoami(), Bun.sleep(20_000).then(() => "none within 20 s")]);
      const asked = Date.now();
      seen["during"] = await reads;
      seen["duringMs"] = Date.now() - asked;
      seen["windowsBefore"] = await windows();
      if (wait === "late") {
        seen["typed"] = await told('keystroke "a"');
        seen["clicked"] = await told("click at {500, 400}");
        await Bun.sleep(40_000);
        seen["windowsAfter40s"] = await windows();
        seen["texts"] = await told("get {name, subrole, value of static texts, name of buttons} of windows");
        await ran("screencapture", "-x", `${OUT}-screen.png`);
      }
      let end: unknown;
      const since = Date.now();
      void Effect.runPromise(opened.ended).then((why) => (end = { why, ms: Date.now() - since }));
      const pages = async () => (await Promise.race([pagesIn(signedIn.generation), Bun.sleep(3_000).then(() => ["silent"])]).catch(() => ["gone"])).length;
      const asScope = way === "scope" ? close().then(() => (seen["scope closed after"] = Date.now() - since)) : undefined;
      seen["asked to close"] = asScope !== undefined ? "scope" : await told(way === "key" ? 'keystroke "w" using command down' : 'click (first button of (first window whose subrole is "AXStandardWindow") whose subrole is "AXCloseButton")');
      while (end === undefined && Date.now() - since < 60_000) await Bun.sleep(20);
      seen["end"] = end ?? "still open after 60 s";
      if (end === undefined) {
        seen["pagesLeft"] = await pages();
        seen["textsThen"] = await told("get {name, subrole, value of static texts, name of buttons} of windows");
        await ran("screencapture", "-x", `${OUT}-still-open.png`);
      }
      seen["windowsThen"] = await windows();
      if (asScope !== undefined) await Promise.race([asScope, Bun.sleep(60_000)]);
      const answering = Date.now();
      seen["afterwards"] = await engine.whoami();
      seen["afterwardsMs"] = Date.now() - answering;
      const closing = Date.now();
      await close();
      seen["scopeMs"] = Date.now() - closing;
      seen["same Chrome"] = lastOf(engine.watch.watched()).pid === pid && alive(pid);
      void chrome;
      seen["next"] = await engine.whoami();
      console.log("RECORD", JSON.stringify(seen));
    });
  }, 240_000);

'''
text = saved[BR].decode(); assert text.count(anchor) == 1
held = '  return Schema.decodeUnknownSync(Evaluated)(await Effect.runPromise(chrome.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true }, sessionId))).result.value;\n'
assert text.count(held) == 1
text = text.replace(held, held.replace('  return Schema', '  try {\n    return Schema') + '  } finally {\n    await Effect.runPromise(chrome.call("Target.detachFromTarget", { sessionId }));\n  }\n')
flags = '  "--no-first-run",\n'; v = saved[V].decode(); assert v.count(flags) == 1
cases = [('simple', 'button', 'at once'), ('handler', 'button', 'at once'), ('simple', 'button', 'late'), ('simple', 'scope', 'at once'), ('handler', 'scope', 'at once'), ('handler', 'button', 'late')]
ran = 0
try:
    BR.write_bytes(text.replace(anchor, probe + anchor).encode())
    if sys.argv[2] == 'noerr': V.write_bytes(v.replace(flags, flags + '  "--noerrdialogs",\n').encode())
    for n in range(int(sys.argv[3])):
        for page, way, wait in cases:
            name = f'{page}-{way}-{wait.replace(" ", "-")}-{n}'
            r = subprocess.run(['bun', 'test', '--timeout', '240000', f'./{BR}', '-t', 'PROBE a page that hangs'], capture_output=True, text=True, env={**os.environ, 'page': page, 'way': way, 'wait': wait, 'OUT': str(S / name)})
            out = r.stdout + r.stderr
            (S / f'{name}.log').write_text(out)
            line = next((x for x in out.splitlines() if x.startswith('RECORD')), None); ran += line is not None
            print(name, line or 'NO RECORD ' + ' / '.join(x for x in out.splitlines() if 'error' in x.lower())[:800], *[x[:200] for x in out.splitlines() if 'stopped at step' in x], flush=True)
finally:
    for f, raw in saved.items(): f.write_bytes(raw)
sys.exit(ran == 0)
