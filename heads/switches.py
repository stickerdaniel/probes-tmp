import pathlib
def sub(file, *pairs):
    path = pathlib.Path(file); text = path.read_text()
    for old, new in pairs:
        assert text.count(old) == 1, (file, old, text.count(old))
        text = text.replace(old, new)
    path.write_text(text)
A = "packages/browser/authoring/"
BLOCK = 'if (process.env["BLOCK"] === "1") for (const from = process.threadCpuUsage().user; process.threadCpuUsage().user - from < 100_000; ); '
sub(A + "pause.ts", ("performance.now() - since < longest", 'process.env["NOPAUSE"] === "1" || performance.now() - since < longest'))
sub(A + "areas.ts", ("const view = yield* viewOf(metrics);", "const view = yield* viewOf(metrics); " + BLOCK))
sub(A + "pixels.ts", ("const raster = yield* rasterOf(data, pause);", BLOCK + "const raster = yield* rasterOf(data, pause);"))
sub(A + "areas.test.ts", ("lengthened(recorded().one, 20_000)", 'lengthened(recorded().one, Number(process.env["TEXTS"] ?? 20_000))'), ("  await run(read(answers));\n", '  if (process.env["COLD"] !== "1") await run(read(answers));\n'))
sub("fixtures/site/pictures.ts", ("lines(5000)", 'lines(Number(process.env["LINES_ASKED"] ?? 5000))'))
sub("packages/browser/test/turns.ts",
    ("let [last, longest, isWorking] = [worked(), 0, true];", "let [last, longest, isWorking] = [worked(), 0, true];\n  const turns: Array<number> = [];"),
    ("longest = Math.max(longest, now - last);", "longest = Math.max(longest, now - last);\n    if (now - last >= 4) turns.push(now - last);"),
    ("return longest;", 'const sum = turns.reduce((all, turn) => all + turn, 0.001);\n  console.error(`TURN longest ${longest.toFixed(1)} ms, share by the old measure ${(Math.max(0, ...turns) / sum).toFixed(3)}, turns of 4 ms and more ${turns.length}, together ${sum.toFixed(0)} ms`);\n  return longest;'))
