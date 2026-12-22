"""usage: first.py <log directory> <rounds>  asks Chrome for the profile used last before the lease opens a window in the Chrome that reads, and runs its tests, the tests around a second profile and the fault that leaves the question out"""
import subprocess, sys
from pathlib import Path
S = Path(sys.argv[1]).resolve() / 'first'; S.mkdir(parents=True, exist_ok=True)
BR, L = Path('apps/engine/test/browsers.ts'), Path('apps/engine/src/lease.ts')
saved = {f: f.read_bytes() for f in (BR, L)}
def edited(text, *pairs):
    for a, b in pairs:
        assert text.count(a) == 1, (text.count(a), a)
        text = text.replace(a, b)
    return text
shown = 'const shown = yield* Effect.asSome(Scope.provide(signInPage(reader, origin, end, context), scope)).pipe(Effect.catchTag("Refused", () => Effect.succeedNone));'
asked = 'const shown = (yield* usedLast(reader, context)) ? yield* Effect.asSome(Scope.provide(signInPage(reader, origin, end, context), scope)).pipe(Effect.catchTag("Refused", () => Effect.succeedNone)) : Option.none();'
helper = '''const usedLast = (chrome: Generation, context: string | undefined) =>
  Effect.flatMap(chrome.call("Target.getBrowserContexts"), Schema.decodeUnknownEffect(Contexts)).pipe(
    Effect.map(({ defaultBrowserContextId }) => defaultBrowserContextId !== undefined && defaultBrowserContextId === context),
    Effect.orElseSucceed(() => false),
  );

'''
described = 'const Described = '
anchor = '  test("a send_message that the site holds while the window of a needs a new Chrome gets'
tests = '''  const withCalls = <A>(answer: (method: string) => Effect.Effect<unknown, Refused> | undefined, use: (engine: AccountEngine & ReturnType<typeof windowsOver>, site: FixtureSite["Service"], windowsAsked: (pid: number) => number) => Promise<A>) => {
    const asked: Array<number> = [];
    return withEngine(
      [enrolled("a")],
      (engine, site) => use({ ...engine, ...windowsOver(engine) }, site, (pid) => asked.filter((entry) => entry === pid).length),
      signedInExceptA,
      (_, chrome) => (method, params, ...rest) => {
        if (method === "Target.createTarget" && Reflect.get(params ?? {}, "hidden") !== true) asked.push(chrome.pid);
        return answer(method) ?? chrome.call(method, params, ...rest);
      },
    );
  };

  test.skipIf(!readsBeside)("the next window of a after the last page of a second Chrome profile closed asks the Chrome that reads for no page and opens in a new Chrome", async () => {
    const observed = await withCalls(() => undefined, async (engine, site, windowsAsked) => {
      const { pid } = await otherProfileUsedLast(engine, site);
      const before = windowsAsked(pid);
      const { refused, close } = await engine.window("a", site.origin);
      const successor = engine.signInPage().generation.pid !== pid;
      await close();
      return { before, after: windowsAsked(pid), refused, successor, next: await engine.whoami() };
    });
    expect(observed).toEqual({ before: 1, after: 1, refused: undefined, successor: true, next: { id: "a" } });
  }, 120_000);

  test.skipIf(!readsBeside)("the window of a opens in a new Chrome when the Chrome that reads does not say which profile was used last", async () => {
    const failing = (method: string) => (method === "Target.getBrowserContexts" ? Effect.fail(new Refused({ method, detail: "The test refuses the question." })) : undefined);
    const observed = await withCalls(failing, async (engine, site, windowsAsked) => {
      await engine.whoami();
      const { pid } = lastOf(engine.watch.watched());
      const { refused, close } = await engine.window("a", site.origin);
      const signedIn = engine.signInPage();
      await sessionInWindow(site, signedIn);
      await close();
      return { asked: windowsAsked(pid), refused, successor: signedIn.generation.pid !== pid, next: await engine.whoami() };
    });
    expect(observed).toEqual({ asked: 0, refused: undefined, successor: true, next: { id: "a" } });
  }, 120_000);

  test.skipIf(!readsBeside)("a second window of a opens in the Chrome that reads when no other profile was used", async () => {
    const observed = await using([enrolled("a")], async (engine, site) => {
      const { close, signedIn } = await windowInReadChrome(engine, site);
      await close();
      const second = await engine.window("a", site.origin);
      const successor = engine.signInPage().generation.pid !== signedIn.generation.pid;
      await second.close();
      return { refused: second.refused, successor, next: await engine.whoami() };
    });
    expect(observed).toEqual({ refused: undefined, successor: false, next: { id: "a" } });
  }, 120_000);

  test("PROBE a second window of a 5 s after the first one closed", async () => {
    const answers: Array<unknown> = [];
    const observed = await withCalls(() => undefined, async (engine, site) => {
      const { close, signedIn } = await windowInReadChrome(engine, site);
      const { generation } = signedIn;
      const named = async (when: string) => answers.push({ when, contexts: await Effect.runPromise(generation.chrome.call("Target.getBrowserContexts")) });
      await named("window open");
      await close();
      await named("just closed");
      await Bun.sleep(5_000);
      await named("5 s later");
      const second = await engine.window("a", site.origin);
      const successor = engine.signInPage().generation.pid !== generation.pid;
      await second.close();
      console.log("RECORD", JSON.stringify({ successor, answers }));
      return { refused: second.refused, successor, next: await engine.whoami() };
    });
    expect(observed).toEqual({ refused: undefined, successor: false, next: { id: "a" } });
  }, 120_000);

'''
NEXT, SILENT, SECOND = 'the next window of a after the last page', 'does not say which profile was used last', 'a second window of a opens in the Chrome that reads'
AROUND = '|'.join([NEXT, SILENT, SECOND, 'a second Chrome profile', 'needs a new Chrome', 'that the caller cancels'])
def run(name, test):
    r = subprocess.run(['bun', 'test', '--timeout', '120000', f'./{BR}', '-t', test], capture_output=True, text=True)
    out = r.stdout + r.stderr
    (S / f'{name}.log').write_text(out)
    print(f'== {name} exit {r.returncode}', *[f'   {x[:600]}' for x in out.splitlines() if x.startswith(('RECORD', '(pass)', '(fail)', '+ ', '- ', 'error:')) or 'stopped at step 3' in x], sep='\n', flush=True)
    return r.returncode
lease = edited(saved[L].decode(), (shown, asked), (described, 'const Contexts = Schema.Struct({ defaultBrowserContextId: Schema.optionalKey(Schema.String) });\n\n' + described), ('const signInPage = ', helper + 'const signInPage = '))
FAULTS = {
    'f-question-left-out': (edited(lease, ('(yield* usedLast(reader, context)) ? ', 'true ? ')), NEXT),
    'f-silent-tries': (edited(lease, ('Effect.orElseSucceed(() => false),\n  );\n\nconst signInPage', 'Effect.orElseSucceed(() => true),\n  );\n\nconst signInPage')), SILENT),
    'f-question-says-no': (edited(lease, ('defaultBrowserContextId !== undefined && defaultBrowserContextId === context', 'false')), SECOND),
}
bad = green = 0
try:
    BR.write_bytes(edited(saved[BR].decode(), (anchor, tests + anchor)).encode())
    L.write_bytes(lease.encode())
    for command in ('typecheck', 'lint'):
        r = subprocess.run(['bun', 'run', command], capture_output=True, text=True); print(command, r.returncode, (r.stdout + r.stderr)[-1500:] if r.returncode else '', flush=True)
    for n in range(5): bad += run(f'pause-{n}', 'PROBE a second window of a 5 s') != 0
    if int(sys.argv[2]) == 0: FAULTS = {}
    for n in range(int(sys.argv[2])): bad += run(f'base-{n}', AROUND) != 0
    for name, (text, test) in FAULTS.items():
        L.write_bytes(text.encode()); green += run(name, test) == 0
finally:
    for f, raw in saved.items(): f.write_bytes(raw)
print('base red', bad, 'faults green', green)
sys.exit(bad + green > 0)
