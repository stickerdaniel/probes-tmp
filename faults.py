t = 'packages/browser/supervisor.test.ts -t "before its first answer"'
F = {
 'chrome speaks into nothing': ('packages/browser/launch.ts', 'stderr: "pipe"', 'stderr: "ignore"', t),
 'two lines stay': ('packages/browser/launch.ts', 'const linesKept = 3;', 'const linesKept = 2;', t),
 'the first lines stay': ('packages/browser/launch.ts', '...said.slice(1 - linesKept), words);', '...said.slice(0, linesKept - 1), words);', t),
 'the place in the source stays': ('packages/browser/launch.ts', r'line.replace(/^\[[^\]]*\] /, "").trim()', 'line.trim()', t),
 'an empty line counts': ('packages/browser/launch.ts', 'if (words !== "") said', 'if (words !== undefined) said', t),
 'an empty display has a name': ('packages/browser/launch.ts', 'return display === "" ?', 'return display === "none" ?', t),
 'the display of Chrome stays unnamed': ('packages/browser/launch.ts', 'if (!text.startsWith("Missing X server or $DISPLAY")) return text;', 'if (text !== "") return text;', t),
 'the start keeps the words to itself': ('packages/browser/supervisor.ts', 'words === "" ? reason : `${reason}: ${words}`', 'reason', t),
 'nobody waits for the words': ('packages/browser/launch.ts', 'return Effect.map(Effect.timeoutOption(Fiber.await(listening), lastWordsWithin), () => said.join(", "));', 'return Effect.sync(() => (Fiber.interrupt(listening), lastWordsWithin, said.join(", ")));', t),
}
