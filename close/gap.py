F = "apps/engine/test/browsers.ts"
text = open(F, encoding="utf-8").read()

def once(old, new):
    global text
    assert text.count(old) == 1, (text.count(old), old)
    text = text.replace(old, new)

once("""  const using = <A>(accounts: ReadonlyArray<Enrolled>, use: (engine: AccountEngine & ReturnType<typeof windowsOver>, site: FixtureSite["Service"]) => Promise<A>) =>
    withEngine(
      accounts,
      (engine, site) => use({ ...engine, ...windowsOver(engine) }, site),
      signedInExceptA,
    );
""", """  const using = <A>(accounts: ReadonlyArray<Enrolled>, use: (engine: AccountEngine & ReturnType<typeof windowsOver>, site: FixtureSite["Service"]) => Promise<A>, intercept?: Parameters<typeof watching>[0]) =>
    withEngine(
      accounts,
      (engine, site) => use({ ...engine, ...windowsOver(engine) }, site),
      signedInExceptA,
      intercept,
    );
""")
once("""  const windowOf = async ({ chrome }: Watched, targetId: string) => {
""", """  for (const [name, refused] of [
    ["the first question", (asked: number, _: number) => asked === 1],
    ["every question of the first second", (_: number, after: number) => after < 1_000],
  ] as const) {
    test(`GAP a window that a person closes ends as personClosed when Chrome leaves ${name} for its pages unanswered`, async () => {
      let closed = 0;
      let asked = 0;
      const observed = await using(
        [enrolled("a")],
        async ({ window, signInPage }, site) => {
          const { opened, close } = await window("a", site.origin);
          const { generation, page } = signInPage();
          await signInAt(site, { generation, page });
          closed = Date.now();
          await closeByPerson(generation, page);
          const ended = opened === undefined ? "refused" : await Effect.runPromise(Effect.timeoutOption(opened.ended, Duration.seconds(20)));
          const left = await pagesIn(generation).catch(() => []);
          console.error(`PROBE ${name}: asked ${asked}, ended ${JSON.stringify(ended)}, pages left ${left.length}`);
          await close();
          return { ended, left };
        },
        (_, chrome) => (method, params, sessionId, within) => {
          if (method !== "Target.getTargets" || closed === 0) return chrome.call(method, params, sessionId, within);
          asked += 1;
          return refused(asked, Date.now() - closed) ? Effect.fail(new Refused({ method, detail: "no answer" })) : chrome.call(method, params, sessionId, within);
        },
      );
      expect(observed).toEqual({ ended: Option.some("personClosed"), left: [] });
    }, 120_000);
  }

  const windowOf = async ({ chrome }: Watched, targetId: string) => {
""")
open(F, "w", encoding="utf-8", newline="").write(text)
