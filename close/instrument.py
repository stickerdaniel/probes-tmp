import sys

def edit(file, pairs):
    text = open(file, encoding="utf-8").read()
    for old, new in pairs:
        assert text.count(old) == 1, (file, text.count(old), old)
        text = text.replace(old, new)
    open(file, "w", encoding="utf-8").write(text)

edit("apps/engine/src/lease.ts", [(
    """          const pages = yield* Effect.option(pagesOf(chrome));
""",
    """          const asked = Date.now();
          const answer = yield* Effect.result(pagesOf(chrome));
          console.error(`PROBE ${asked} destroyed ${JSON.stringify(event.params)} opened ${JSON.stringify([...opened])} pages after ${Date.now() - asked} ms ${JSON.stringify(answer)}`);
          const pages = Result.getSuccess(answer);
""")])
edit("packages/browser/test/user-windows-linux.ts", [(
    """  for (const { window, owner } of owned()) if (owner === pid) Bun.spawnSync(["xdotool", "windowactivate", "--sync", window, "key", "ctrl+w"], { stdout: "ignore", stderr: "inherit" });
""",
    """  const seen = () => `focus ${output("xdotool", "getwindowfocus").trim()} active ${output("xdotool", "getactivewindow").trim()} windows ${JSON.stringify(owned().filter(({ owner }) => owner === pid).map(({ window }) => Number(window)))}`;
  console.error(`PROBE ${Date.now()} before the key: ${seen()}`);
  for (const { window, owner } of owned()) {
    if (owner !== pid) continue;
    const started = Date.now();
    const { exitCode } = Bun.spawnSync(["xdotool", "windowactivate", "--sync", window, "key", "ctrl+w"], { stdout: "ignore", stderr: "inherit" });
    console.error(`PROBE ${started} key to ${Number(window)}, exit ${exitCode} after ${Date.now() - started} ms: ${seen()}`);
  }
  for (const later of [1000, 5000, 25000]) setTimeout(() => console.error(`PROBE ${Date.now()} ${later} ms after the key: ${seen()}`), later).unref();
""")])
edit("apps/engine/test/browsers.ts", [(
    """      await closeByPerson(generation, page);
      const ended = opened === undefined ? "refused" : await Effect.runPromise(Effect.timeoutOption(opened.ended, Duration.seconds(30)));
      const answer = await whoami();
""",
    """      await closeByPerson(generation, page);
      const ended = opened === undefined ? "refused" : await Effect.runPromise(Effect.timeoutOption(opened.ended, Duration.seconds(30)));
      console.error(`PROBE ${Date.now()} ended ${JSON.stringify(ended)} pages ${JSON.stringify(await pagesIn(generation).catch((error) => String(error)))} of ${page}`);
      const answer = await whoami();
""")])
