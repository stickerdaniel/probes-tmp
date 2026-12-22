"""usage: cut.py <log directory> <rounds>  opens an ordinary window while the site holds a send_message, with dispatcher and journal"""
import subprocess, sys
from pathlib import Path
S = Path(sys.argv[1]); S.mkdir(parents=True, exist_ok=True)
BR = Path('apps/engine/test/browsers.ts')
saved = BR.read_bytes()
anchor = '  test.skipIf(!readsBeside)("a send_message that the site holds while the window of a needs a new Chrome gets'
probe = '''  for (const side of ["before", "after"] as const)
    test(`PROBE an ordinary window during a send held ${side}`, async () => {
      await using([enrolled("a")], async (engine, site) => {
        const first = await windowInReadChrome(engine, site);
        await first.close();
        const ready = await engine.whoami();
        const reader = lastOf(engine.watch.watched());
        const hold = await Effect.runPromise(site.hold("send", side));
        const since = Date.now();
        const at: Record<string, number> = {};
        const mark = (name: string) => (at[name] ??= Date.now() - since);
        const sent = engine.send().finally(() => mark("send ends"));
        await Effect.runPromise(hold.reached);
        mark("site holds the send");
        void (async () => {
          while (alive(reader.pid)) await Bun.sleep(5);
          mark("read Chrome gone");
        })();
        mark("window asked for");
        const opening = engine.window("a", site.origin).finally(() => mark("window open"));
        await Promise.race([Promise.all([sent, opening]), Bun.sleep(8_000)]);
        const counted = await Effect.runPromise(site.count("send"));
        mark("site released");
        await Effect.runPromise(hold.release);
        const answer = await sent;
        const { refused, close } = await opening;
        await Bun.sleep(1_000);
        await close();
        const claims = await withJournal(engine.root, "retained", (journal) => journal.claims);
        const messages = await Effect.runPromise(site.messages("a", "c-1"));
        console.log("RECORD", JSON.stringify({ side, ready, at, answer, refused, counted, later: await Effect.runPromise(site.count("send")), claims: claims.map(({ state, outcome }) => ({ state, outcome })), hello: messages.filter((message) => JSON.stringify(message).includes("Hello")).length, next: await engine.whoami() }));
      });
    }, 120_000);

'''
text = saved.decode().replace('\r\n', '\n')
assert text.count(anchor) == 1
ran = 0
try:
    BR.write_bytes(text.replace(anchor, probe + anchor).encode())
    for n in range(int(sys.argv[2])):
        r = subprocess.run(['bun', 'test', '--timeout', '120000', f'./{BR.as_posix()}', '-t', 'PROBE an ordinary window'], capture_output=True, text=True, encoding='utf-8', errors='replace')
        out = r.stdout + r.stderr
        with open(S / 'cut.log', 'a', encoding='utf-8') as log: log.write(f'##### {n}\n{out}\n')
        lines = [x for x in out.splitlines() if x.startswith('RECORD') or 'stopped at step' in x]
        ran += sum(x.startswith('RECORD') for x in lines)
        print(n, 'exit', r.returncode, *lines, sep='\n  ', flush=True)
        if r.returncode: print(out[-3000:].encode('ascii', 'replace').decode())
finally:
    BR.write_bytes(saved)
sys.exit(ran == 0)
