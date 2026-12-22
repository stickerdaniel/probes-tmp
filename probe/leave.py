"""usage: leave.py <log directory> <plain|noerr> <rounds>  a person leaves a typed form through the red button, and ends a hung page through its dialog"""
import os, subprocess, sys
from pathlib import Path
S = Path(sys.argv[1]).resolve() / f'leave-{sys.argv[2]}'; S.mkdir(parents=True, exist_ok=True)
BR, V = Path('apps/engine/test/browsers.ts'), Path('packages/browser/supervisor.ts')
saved = {f: f.read_bytes() for f in (BR, V)}
anchor = '  test("a send_message that the site holds while the window of a needs a new Chrome gets'
probe = r'''  test("PROBE a person who leaves the sign-in window", async () => {
    await using([enrolled("a")], async (engine, site) => {
      const { kind = "", OUT = "" } = process.env;
      const { opened, close } = await engine.window("a", site.origin);
      if (opened === undefined) throw new Error("no window");
      const signedIn = engine.signInPage();
      const { pid, chrome } = signedIn.generation;
      await sessionInWindow(site, signedIn);
      await Effect.runPromise(opened.raise);
      const ran = async (...command: Array<string>) => {
        const child = Bun.spawn(command, { stdout: "pipe", stderr: "pipe" });
        const stop = setTimeout(() => child.kill(), 45_000);
        const text = (await new Response(child.stdout).text()) + (await new Response(child.stderr).text());
        clearTimeout(stop);
        return text.trim();
      };
      const told = (what: string) => ran("osascript", "-e", `tell application "System Events" to tell (first process whose unix id is ${pid}) to ${what}`);
      const windows = async () => (await ran("/tmp/signin-windows")).split("\n").filter((line) => line.startsWith(`pid=${pid} `) && line.includes("onscreen=1")).map((line) => line.slice(line.indexOf("name=")));
      const shot = (name: string) => ran("screencapture", "-x", `${OUT}-${name}.png`);
      const clickAt = (x: number, y: number) =>
        ran("osascript", "-l", "JavaScript", "-e", `ObjC.import("CoreGraphics"); function run(argv) { const point = $.CGPointMake(Number(argv[0]), Number(argv[1])); for (const type of [$.kCGEventMouseMoved, $.kCGEventLeftMouseDown, $.kCGEventLeftMouseUp]) { $.CGEventPost($.kCGHIDEventTap, $.CGEventCreateMouseEvent($(), type, point, $.kCGMouseButtonLeft)); delay(0.1); } return "clicked"; }`, String(x), String(y));
      const placed = async (title: string) => {
        const line = (await windows()).find((shown) => shown.startsWith(`name=${title}`));
        const [, x, y, w, h] = / x=(\d+) y=(\d+) w=(\d+) h=(\d+)$/.exec(line ?? "") ?? [];
        return h === undefined ? undefined : { x: Number(x), y: Number(y), w: Number(w), h: Number(h) };
      };
      const texts = () => told("get {name, subrole, value of static texts, name of buttons} of windows");
      const seen: Record<string, unknown> = { kind };
      const inside = async (expression: string) => {
        const { sessionId } = Schema.decodeUnknownSync(Attached)(await Effect.runPromise(chrome.call("Target.attachToTarget", { targetId: signedIn.page, flatten: true })));
        try {
          return await Effect.runPromise(chrome.call("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: false }, sessionId));
        } finally {
          await Effect.runPromise(chrome.call("Target.detachFromTarget", { sessionId }));
        }
      };
      const attached = async () => JSON.stringify(await Effect.runPromise(chrome.call("Target.getTargets", { filter: [{}] }))).match(new RegExp(`"targetId":"${signedIn.page}"[^}]*?"attached":(true|false)`))?.[1];
      await inside("void location.reload()");
      await Bun.sleep(2_000);
      seen["front"] = await told("set frontmost to true");
      await inside(`void (() => {
        document.body.innerHTML = '<input id="name" style="position:fixed;left:40px;top:120px;width:800px;height:200px;font-size:40px">';
        const field = document.getElementById("name");
        let clicks = 0;
        addEventListener("pointerdown", (event) => { if (event.isTrusted) clicks += 1; }, true);
        if (${JSON.stringify(kind)} !== "exit-simple") addEventListener("beforeunload", (event) => { if (field.value !== "" || ${JSON.stringify(kind)} !== "typed") event.preventDefault(); });
        setInterval(() => { document.title = "typed=" + field.value + " clicks=" + clicks + " active=" + navigator.userActivation.hasBeenActive; }, 100);
      })()`);
      await Bun.sleep(1_000);
      seen["windowsAtFirst"] = await windows();
      if (kind !== "untyped") {
        seen["click"] = await clickAt(400, 400);
        await Bun.sleep(300);
        seen["keys"] = await told('keystroke "hello"');
        await Bun.sleep(700);
      }
      seen["windowsAfterTyping"] = await windows();
      seen["attached"] = await attached();
      let end: { readonly why: unknown; readonly at: number } | undefined;
      void Effect.runPromise(opened.ended).then((why) => (end = { why, at: Date.now() }));
      const endedAfter = async (since: number, ms: number) => {
        while (end === undefined && Date.now() - since < ms) await Bun.sleep(20);
        return end === undefined ? `still open after ${ms / 1_000} s` : { why: end.why, ms: end.at - since };
      };
      const pressRed = async () => {
        const shown = await placed("typed=");
        if (shown === undefined) throw new Error("no window to close");
        const since = Date.now();
        seen["red"] = await clickAt(shown.x + 20, shown.y + 20);
        return since;
      };
      if (kind.startsWith("exit")) {
        await inside(`void setTimeout(() => { for (;;); }, 100)`);
        await Bun.sleep(1_000);
        await told('keystroke "a"');
        await clickAt(400, 400);
        const since = Date.now();
        let exit = await placed("Page Unresponsive");
        while (exit === undefined && Date.now() - since < 60_000) {
          await Bun.sleep(500);
          exit = await placed("Page Unresponsive");
        }
        seen["dialogAfterMs"] = exit === undefined ? "none within 60 s" : Date.now() - since;
        seen["texts"] = await texts();
        seen["windowsWithDialog"] = await windows();
        await shot("dialog");
        if (exit !== undefined) {
          const exiting = Date.now();
          await clickAt(exit.x + 285, exit.y + 210);
          seen["endAfterExit"] = await endedAfter(exiting, 5_000);
          seen["windowsAfterExit"] = await windows();
          seen["dialogLeft"] = (await windows()).some((line) => line.startsWith("name=Page Unresponsive"));
          await shot("after-exit");
        }
        if (end === undefined) seen["endAfterRed"] = await endedAfter(await pressRed(), 20_000);
      } else {
        const since = await pressRed();
        await endedAfter(since, 2_000);
        seen["endWithin2s"] = end === undefined ? "still open" : { why: end.why, ms: end.at - since };
        const question = await placed("Leave site?");
        seen["question"] = question !== undefined;
        seen["texts"] = await texts();
        seen["windowsWithQuestion"] = await windows();
        await shot("question");
        seen["whoamiDuringQuestion"] = end === undefined ? await Promise.race([engine.whoami(), Bun.sleep(20_000).then(() => "none within 20 s")]) : undefined;
        if (end === undefined) {
          const leaving = Date.now();
          if (question !== undefined) await clickAt(question.x + question.w - 60, question.y + question.h - 38);
          seen["endAfterLeave"] = await endedAfter(leaving, 5_000);
          if (end === undefined) {
            await shot("not-left");
            const returning = Date.now();
            await told("key code 36");
            seen["endAfterReturn"] = await endedAfter(returning, 10_000);
          }
        }
      }
      seen["windowsThen"] = await windows();
      await shot("then");
      seen["afterwards"] = await engine.whoami();
      const closing = Date.now();
      await close();
      seen["scopeMs"] = Date.now() - closing;
      seen["same Chrome"] = lastOf(engine.watch.watched()).pid === pid && alive(pid);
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
cases = [('typed', n) for n in range(int(sys.argv[3]))] + [('untyped', 0), ('exit-simple', 0), ('exit-handler', 0)]
ran = 0
try:
    BR.write_bytes(text.replace(anchor, probe + anchor).encode())
    if sys.argv[2] == 'noerr': V.write_bytes(v.replace(flags, flags + '  "--noerrdialogs",\n').encode())
    for kind, n in cases:
        name = f'{kind}-{n}'
        r = subprocess.run(['bun', 'test', '--timeout', '240000', f'./{BR}', '-t', 'PROBE a person who leaves'], capture_output=True, text=True, env={**os.environ, 'kind': kind, 'OUT': str(S / name)})
        out = r.stdout + r.stderr
        (S / f'{name}.log').write_text(out)
        line = next((x for x in out.splitlines() if x.startswith('RECORD')), None); ran += line is not None
        print(name, line or 'NO RECORD ' + ' / '.join(x for x in out.splitlines() if 'error' in x.lower())[:800], *[x[:200] for x in out.splitlines() if 'stopped at step' in x], flush=True)
finally:
    for f, raw in saved.items(): f.write_bytes(raw)
sys.exit(ran == 0)
