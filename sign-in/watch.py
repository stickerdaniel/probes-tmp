def sub(p,*pairs):
    s=open(p,encoding='utf-8',newline='').read()
    for a,b in pairs:
        assert s.count(a)==1,(p,a,s.count(a)); s=s.replace(a,b)
    open(p,'w',encoding='utf-8',newline='').write(s)
at='apps/desktop/e2e/interface/'
say='const seenAt = (...parts: ReadonlyArray<unknown>) => console.error(`SEEN ${new Date().toISOString().slice(11, 23)} %s ${parts.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join(" ")}`);\n\n'
sub('apps/engine/src/connect.ts',
('const sessionUnavailable: CatalogError =',say%'engine'+'const toldOf = (event: any) => ({ is: event._tag, by: event.by, finding: event.finding?._tag, error: (event.error ?? event.finding?.error)?._tag, refusal: event.refusal?._tag });\n\nconst sessionUnavailable: CatalogError ='),
('      const state = next(held.state, event);\n','      const state = next(held.state, event);\n      seenAt(held.attempt.slice(-4), held.state._tag, toldOf(event), "->", state._tag);\n'),
('      const held = yield* heldOf(attempt);\n      if (known !== undefined) yield*','      const held = yield* heldOf(attempt);\n      seenAt(attempt.slice(-4), "follow begins with", known ?? "nothing", "at", held.state._tag);\n      if (known !== undefined) yield*'),
('      return yield* seen(held);\n    });\n\n  const present:','      return yield* seen(held);\n    }).pipe(Effect.onExit((exit: any) => Effect.sync(() => seenAt(attempt.slice(-4), "follow with", known ?? "nothing", "ends", exit._tag, exit.value?.state ?? ""))));\n\n  const present:'),
)
sub('apps/engine/src/lease.ts',
('const signInPage = (',say%'lease'+'const signInPage = ('),
('          if (event.method !== "Target.targetDestroyed") continue;\n','          if (event.method !== "Target.targetDestroyed") continue;\n          seenAt(chrome.pid, "destroyed", (event.params as any).targetId);\n'),
('          if ((yield* Effect.retry(pagesOf(chrome), pagesAskedAgain)).length === 0) return yield* end("personClosed");','          const pagesLeft = yield* Effect.retry(pagesOf(chrome), pagesAskedAgain);\n          seenAt(chrome.pid, "pages left", pagesLeft);\n          if (pagesLeft.length === 0) return yield* end("personClosed");'),
('                reason ??= why;\n','                seenAt("window closes for", why, "first reason", reason ?? why);\n                reason ??= why;\n'),
('                yield* Deferred.succeed(ended, reason ?? "chromeEnded");\n','                yield* Deferred.succeed(ended, reason ?? "chromeEnded");\n                seenAt("window has ended for", reason ?? "chromeEnded");\n'),
('          return yield* Effect.flatMap(Effect.forkIn(asked, lifetime), Fiber.join);\n        });\n\n      const withChrome','          seenAt(account.slice(-4), "identify begins");\n          return yield* Effect.flatMap(Effect.forkIn(asked, lifetime), Fiber.join).pipe(Effect.onExit((exit) => Effect.sync(() => seenAt(account.slice(-4), "identify ends", exit._tag))));\n        });\n\n      const withChrome'),
)
sub('apps/desktop/src/effect/accounts.ts',
('const store = Effect','const seenAt = (...parts: ReadonlyArray<unknown>) => console.log(`SEEN ${new Date().toISOString().slice(11, 23)} app ${Math.round(performance.timeOrigin) % 100000} ${parts.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join(" ")}`);\n\nlet lastSeen = "";\n\nconst store = Effect'),
('export const change = (next: (known: Known) => Known) => SubscriptionRef.update(store, next);','export const change = (next: (known: Known) => Known) =>\n  Effect.tap(SubscriptionRef.update(store, next), () =>\n    Effect.sync(() => {\n      const { accounts, signIns, over, behind, screen } = now();\n      const text = JSON.stringify({ accounts: accounts?.map(({ state }) => state) ?? null, signIns: signIns.map(({ attempt, step, account }) => [attempt?.slice(-4), step._tag, account]), over: over.map((one) => one.slice(-4)), behind, screen: screen !== null });\n      if (text !== lastSeen) seenAt("store", text);\n      lastSeen = text;\n    }),\n  );'),
('  const listed = yield* Effect.result(sites);\n','  seenAt("list", accounts.map(({ state }) => state), attempts.map(({ attempt, state }) => [attempt.slice(-4), state]));\n  const listed = yield* Effect.result(sites);\n'),
('const asking = (first: Effect.Effect<unknown>) => (request: AccountConnectRequest) =>\n  Effect.match(','const asking = (first: Effect.Effect<unknown>) => (request: AccountConnectRequest) =>\n  Effect.tap(Effect.suspend(() => (seenAt("asks", request), askingOnce(first)(request))), (reply) => Effect.sync(() => seenAt("answer to", request, "is", reply)));\n\nconst askingOnce = (first: Effect.Effect<unknown>) => (request: AccountConnectRequest) =>\n  Effect.match('),
)
sub(at+'cases/connect.ts',
('  await page.goto("/accounts");\n','  page.on("console", (message) => void (message.text().startsWith("SEEN") && console.log(message.text())));\n  await page.goto("/accounts");\n'),
('  await page.reload();\n','  const said = (...parts: ReadonlyArray<unknown>) => console.log(`SEEN ${new Date().toISOString().slice(11, 23)} test ${parts.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join(" ")}`);\n  said("reloads");\n  await page.reload();\n'),
('''  await engine.signsIn("a");
  await expect(badge).toHaveText("Connected", { timeout: 60_000 });
''','''  const [running] = (await engine.ask("account list", {})).attempts ?? [];
  if (running === undefined) throw new Error("No sign-in runs.");
  said("the person signs in");
  await engine.signsIn("a");
  said("the test holds the window for closed");
  const connects = async (within: number) => {
    const until = Date.now() + within;
    while (Date.now() < until) {
      if ((await badge.allInnerTexts()).join() === "Connected") return true;
      await page.waitForTimeout(200);
    }
    return false;
  };
  if (!(await connects(12_000))) {
    said("RED ROUND, the row", await row.allInnerTexts());
    for (let turn = 0; turn < 8; turn++) {
      const { accounts, attempts } = await engine.ask("account list", {});
      said("own list", accounts.map(({ state }) => state), attempts ?? []);
      const state = attempts?.find(({ attempt }) => attempt === running.attempt)?.state;
      said("own follow", await engine.ask("account connect", { form: "follow", attempt: running.attempt, ...(state === undefined ? {} : { state }) }).catch(String));
      if (await connects(4_000)) said("the row is Connected after all");
    }
    throw new Error("The row stood at Signing in for more than 12 seconds.");
  }
  said("the row is Connected");
  if (add !== null) return;
'''),
)
sub(at+'chrome.mts',
('import { watching } from','import { pagesIn, watching } from'),
('const clockAhead = () => {',say%'chrome'+'const clockAhead = () => {'),
('  const signs = async (person: Person) => {\n','''  const { shownWindows } = await (process.platform === "win32" ? import("../../../../packages/browser/test/user-windows-win32.ts") : import("../../../../packages/browser/test/user-windows-linux.ts"));
  const watches = async (window: Awaited<ReturnType<typeof newest>>) => {
    let last = "";
    for (const until = Date.now() + 110_000; Date.now() < until; await Bun.sleep(150)) {
      const { pid } = window.generation;
      const now = JSON.stringify({ pid, page: window.page, generations: watch.watched().map(({ pid, stopped }) => [pid, stopped]), pages: await pagesIn(window.generation).catch((error) => `no answer: ${String(error).slice(0, 80)}`), shown: shownWindows().filter(({ owner }) => owner === pid).length });
      if (now !== last) seenAt(now);
      last = now;
    }
  };
  const signs = async (person: Person) => {
'''),
('    if (person !== "nobody") await evaluateIn(window, signedInAs(person));\n    return window;\n','    void watches(window);\n    if (person !== "nobody") await evaluateIn(window, signedInAs(person));\n    return window;\n'),
('      await closeByPerson(window.generation, window.page);\n      await Bun.sleep(1_000);\n','      seenAt("press", press + 1);\n      await closeByPerson(window.generation, window.page);\n      await Bun.sleep(1_000);\n'),
)
