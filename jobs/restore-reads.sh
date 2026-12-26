sudo apt-get update -qq && sudo apt-get install -y -qq --no-install-recommends openbox xvfb x11-utils xauth
(cd apps/desktop && bunx playwright install chromium --only-shell)
bash .github/chrome-stable.sh
cat > /tmp/reads.py <<'PY'
p='apps/desktop/e2e/interface/shell.ts'; s=open(p).read()
a='sendToEngine: (id: number, bytes: Uint8Array) => connections.get(id)?.send(bytes),'
assert s.count(a)==1
s=s.replace(a,'sendToEngine: (id: number, bytes: Uint8Array) => { sends.push({ at: Date.now(), text: Buffer.from(bytes).toString("latin1") }); connections.get(id)?.send(bytes); },')
s+='\nexport const sends: Array<{ at: number; text: string }> = [];\n'
open(p,'w').write(s)
p='apps/desktop/e2e/interface/cases/'
s=open(p+'activity.ts').read()
i=s.index('const limitsIn'); j=s.index('test("a limit comes back')
open(p+'reads.ts','w').write('import { type Engine, expect, test } from "../fixture.ts";\nimport { sends } from "../shell.ts";\n\ntest.use({ accounts: { Ada: "active" } });\n\n'+s[i:j]+'''
for (const { rate, wait } of [{ rate: 1, wait: 6000 }, { rate: 6, wait: 6000 }, { rate: 1, wait: 64000 }]) {
  test(`reads at rate ${rate} with ${wait}`, async ({ page, engine }, info) => {
    test.skip(wait > 10000 && info.repeatEachIndex > 1);
    test.setTimeout(120000);
    const ada = await engine.selectorOf("Ada");
    await lowered(engine, ada);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate });
    const from = sends.length;
    const start = Date.now();
    const reads = () => sends.slice(from).filter(({ text }) => text.includes("activity writes")).map(({ at }) => at - start);
    await page.goto("/activity");
    const button = page.getByRole("button", { name: "Restore: Changed the Fixture site limit for message from 10 to 6 a week" });
    await expect(button).toBeVisible({ timeout: 60000 });
    const visible = Date.now() - start;
    const early = reads().length;
    await page.waitForTimeout(wait);
    const loaded = reads();
    await setTo(engine, ada, "message", 8);
    const clicked = Date.now() - start;
    await button.click();
    await expect(page.getByRole("status").filter({ hasText: "nothing was restored" })).toBeVisible();
    await page.waitForTimeout(1500);
    const sent = sends.slice(from).filter(({ text }) => text.includes("limit set")).map(({ at }) => at - start);
    console.log(`READS ${JSON.stringify({ rate, wait, visible, early, loaded, clicked, restoreSent: sent, later: reads().slice(loaded.length) })}`);
  });
}
''')
PY
python3 /tmp/reads.py || exit 1
timeout -k 10 420 xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bash -c "openbox & until xprop -root _NET_SUPPORTING_WM_CHECK | grep -q 'window id'; do sleep 0.1; done; bun run e2e:interface --workers=4 --repeat-each=16 reads.ts" > "$TEMP/run.txt" 2>&1; s=$?
grep READS "$TEMP/run.txt"; grep -E "passed|failed|skipped" "$TEMP/run.txt"; [ $s = 0 ] || tail -60 "$TEMP/run.txt"
exit $s
