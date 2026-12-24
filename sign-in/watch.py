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
sub('packages/browser/supervisor.ts',
('export const generation = <E>(','''const chromesBefore: Array<{ readonly pid: number; readonly profile: string }> = [];

const lives = (pid: number) => {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
};

'''+say%'supervisor'+'''export const generation = <E>('''),
('    const table = options.table ?? processTable();\n','''    const table = options.table ?? processTable();
    const whose = `${layout.root.slice(-6)} ${options.place ?? "userDesktop"}`;
    const wantedAt = Date.now();
    const told = (...parts: ReadonlyArray<unknown>) => seenAt(`+${Date.now() - wantedAt}ms`, whose, ...parts);
    const living = () => chromesBefore.filter(({ pid, profile }) => profile === layout.profile && lives(pid)).map(({ pid }) => pid);
    told("wanted, earlier ones alive", living());
'''),
('    yield* clearLeftovers(layout, process.platform, table);\n','    const leftovers = yield* Effect.tapError(clearLeftovers(layout, process.platform, table), (error) => Effect.sync(() => told("not cleared", error)));\n    told("cleared", leftovers, "earlier ones alive", living());\n'),
('    yield* writeRecord(layout, { pid: launched.pid, profile: layout.profile });\n','''    told("launched", launched.pid, "earlier ones alive", living());
    chromesBefore.push({ pid: launched.pid, profile: layout.profile });
    let heard = false;
    yield* Effect.forkScoped(
      Effect.gen(function* () {
        for (let turn = 0; turn < 12; turn++) {
          yield* Effect.sleep(Duration.seconds(5));
          if (heard) return;
          const rows = yield* Effect.orElseSucceed(table, () => []);
          told("SILENT", launched.pid, "earlier ones alive", living(), "own processes", yield* launched.members, "on the profile", rows.filter(({ args }) => JSON.stringify(args ?? "").includes(path.basename(layout.root))).map(({ pid, parent }) => [pid, parent]));
        }
      }),
    );
    yield* writeRecord(layout, { pid: launched.pid, profile: layout.profile });
'''),
('    const created = yield* creationOf(launched.pid, table);\n','    const created = yield* creationOf(launched.pid, table);\n    told("found in the table", launched.pid);\n    const askedAt = Date.now();\n'),
('        const result = yield* stopBrowser(launched, profileReleased(layout), options.steps);\n','        told("ends", launched.pid);\n        const result = yield* stopBrowser(launched, profileReleased(layout), options.steps);\n        told("has ended", launched.pid, result);\n'),
('options.firstAnswer ?? Duration.seconds(60)).pipe(\n','options.firstAnswer ?? Duration.seconds(60)).pipe(\n      Effect.onExit((exit) => Effect.sync(() => { heard = true; told("FIRST ANSWER", launched.pid, exit._tag, "after", Date.now() - askedAt, "ms, since the start"); })),\n'),
)
sub('fixtures/site/site.ts',
('  Effect.andThen(Effect.andThen(state.request(operation), state.session(request.cookies[sessionCookie])), handler(request));','  Effect.andThen(Effect.andThen(Effect.andThen(Effect.sync(() => console.error(`SEEN ${new Date().toISOString().slice(11, 23)} site ${request.method} ${request.url}`)), state.request(operation)), state.session(request.cookies[sessionCookie])), handler(request));'),
)
sub(at+'cases/connect.ts',
('test.setTimeout(240_000);','test.setTimeout(900_000);'),
('  await page.goto("/accounts");\n','''  const said = (...parts: ReadonlyArray<unknown>) => console.log(`SEEN ${new Date().toISOString().slice(11, 23)} test ${parts.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join(" ")}`);
  page.on("console", (message) => void (message.text().startsWith("SEEN") && console.log(message.text())));
  await page.goto("/accounts");
'''),
('  await page.reload();\n','  said("reloads");\n  await page.reload();\n'),
('''  await engine.signsIn("a");
  await expect(badge).toHaveText("Connected", { timeout: 60_000 });
''','''  const [running] = (await engine.ask("account list", {})).attempts ?? [];
  if (running === undefined) throw new Error("No sign-in runs.");
  said("the person signs in");
  await engine.signsIn("a");
  said("the test holds the window for closed");
  const began = Date.now();
  let red = false;
  let connected = false;
  for (let last = "", lastAsked = 0; Date.now() - began < 150_000; await page.waitForTimeout(200)) {
    const seen = JSON.stringify([(await row.allInnerTexts()).join(" / "), await dialog.allInnerTexts()]);
    if (red && seen !== last) said("the person reads", JSON.parse(seen));
    last = seen;
    connected = (await badge.allInnerTexts()).join() === "Connected";
    if (connected || (await badge.allInnerTexts()).join() === "Not connected") break;
    if (!red && Date.now() - began > 10_000) {
      red = true;
      said("RED ROUND");
      await step.click();
    }
    if (red && Date.now() - lastAsked > 10_000) {
      lastAsked = Date.now();
      const { accounts, attempts } = await engine.ask("account list", {});
      said("own list", accounts.map(({ state }) => state), attempts ?? []);
      void engine.ask("account connect", { form: "follow", attempt: running.attempt }).then((reply) => said("own follow", reply), (error) => said("own follow fails", String(error), error));
    }
  }
  if (red) {
    await page.waitForTimeout(1_000);
    said("RED ROUND ends after", Date.now() - began, connected ? "Connected" : "not connected", "the person reads", (await row.allInnerTexts()).join(" / "), await dialog.allInnerTexts());
    throw new Error("The row stood at Signing in for more than 10 seconds.");
  }
'''),
)
for name in ['connect','systems']:
    p=at+'cases/'+name+'.ts'; s=open(p,encoding='utf-8',newline='').read(); open(p,'w',encoding='utf-8',newline='').write(s.replace('timeout: 60_000','timeout: 150_000'))
sub(at+'chrome.mts',
('const clockAhead = () => {',say%'chrome'+'const clockAhead = () => {'),
('      await closeByPerson(window.generation, window.page);\n      await Bun.sleep(1_000);\n','      seenAt("press", press + 1, "on", window.generation.pid);\n      await closeByPerson(window.generation, window.page);\n      await Bun.sleep(1_000);\n'),
)
