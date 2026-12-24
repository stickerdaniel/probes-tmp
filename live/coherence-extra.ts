
const unseen = "a page of the site closed before the program saw it";

const watchOf = (loud: boolean) => {
  const watch = makeWatch(() => undefined);
  const sent: Array<string> = [];
  const fault: Fault = {
    call: (chrome) => {
      if (watch.stopped() === unseen) watch.reset();
      const counted: Generation["call"] = (method, params, sessionId, within) => {
        sent.push(method);
        const passed = chrome.call(method, params, sessionId, within);
        const own = method === "Page.createIsolatedWorld" && params !== undefined && Reflect.get(params, "worldName") === "ownmcp-live";
        return loud && own ? Effect.andThen(chrome.call("Runtime.enable", {}, sessionId), passed) : passed;
      };
      return Effect.runSync(Scope.provide(watch.instrument("a", { ...chrome, call: counted }), Scope.makeUnsafe())).call;
    },
  };
  return { watch, sent, fault };
};

for (const loud of [false, true]) {
  test(
    `the sign-in window that the live reads look at, ${loud ? "loud" : "quiet"}`,
    async () => {
      const seen = watchOf(loud);
      const found = differing(recorded(`window-watched-${loud ? "loud" : "quiet"}`, await bothLayers("window watched", (tab) => signInWindow(tab, seen.fault))));
      const more = found.filter((signal) => !(windowBaseline ?? []).includes(signal));
      console.log(`PROOF window ${loud ? "loud" : "quiet"}: ${JSON.stringify({ app: windowBaseline, more, less: (windowBaseline ?? []).filter((signal) => !found.includes(signal)), stopped: seen.watch.stopped() ?? "no", attached: seen.sent.filter((method) => method === "Target.attachToTarget").length })}`);
      if (loud) expect(more.length).toBeGreaterThan(0);
      else expect({ more, stopped: seen.watch.stopped() === unseen ? undefined : seen.watch.stopped() }).toEqual({ more: [], stopped: undefined });
    },
    minutes(4),
  );
}
