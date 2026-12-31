REACH = "apps/engine/src/clients/reach.ts"
HELPER = "apps/engine/src/clients/reach-helper.ts"
JOURNAL = "apps/engine/src/clients/journal.ts"
CONFIGURATOR = "apps/engine/src/clients/configurator.ts"
FILES = "apps/engine/src/clients/files.ts"
LAYER = "apps/engine/src/clients/layer.ts"
MAIN = "apps/engine/src/main.ts"
F = {
    "each name of a folder is asked": (REACH, "answers: (file) => Effect.flatMap(answersWithin(path.dirname(file)), (answered) => (answered ? answersWithin(file) : Effect.succeed(false))),", "answers: (file) => answersWithin(file),"),
    "only the folder is asked": (REACH, "(answered ? answersWithin(file) : Effect.succeed(false))", "Effect.succeed(answered)"),
    "the limit starts anew with each question": (REACH, "(yield* Effect.promise(() => asked.from)) + wait - performance.now()", "wait"),
    "the start of the helper counts": (REACH, "from: running().ready.then(() => performance.now())", "from: Promise.resolve(performance.now()).finally(() => void running())"),
    "the clock of the computer counts": (REACH, "const startWait = 10_000;", "const startWait = 10_000;\n\nconst performance = { now: () => Date.now() };"),
    "the start counts into the second of the page": (CONFIGURATOR, "(read) => Effect.andThen(settings.reach.ready, read)", "(read) => read"),
    "a helper with an open question ends": (REACH, "if (known.values().every(({ isAnswered }) => isAnswered)) restLater();", "restLater();"),
    "an open question does not keep the helper": (REACH, "    asked.by = by;\n    clearTimeout(rest);\n", "    asked.by = by;\n"),
    "a helper never ends": (REACH, "      resting?.helper?.end();", "      void resting;"),
    "a dead helper is kept": (REACH, "    if (current !== gone) return;\n    current = undefined;", "    if (current !== gone) return;"),
    "a dead helper answers for its open questions": (REACH, "if (isAskedAgain && !asked.isLost) {", "if (false) {"),
    "a helper that always dies is asked for ever": (REACH, "        asked.isLost = true;\n", ""),
    "a helper without a sign stays": (REACH, "      lost(by, true);\n      by.helper?.end();\n", ""),
    "a healthy helper is replaced": (REACH, "if (path === proof) started.isProving = false;", "if (path === proof) return;"),
    "the helper gives no sign": (HELPER, "if (file !== proof) await touch(file);", "if (file === proof) return;\n  await touch(file);"),
    "a silent path is asked for once": (REACH, "        asked.timer = later(asked.pause, () => ask(path, asked));\n", ""),
    "asking again has no end": (REACH, "if (!isRepeat || by.repeats <= repeats) by", "by"),
    "an old question counts": (REACH, "file === undefined || newest.get(file) !== line", "file === undefined"),
    "writing to a dead helper throws": (REACH, "void tell(`${question} ${JSON.stringify(file)}\\n`).catch(() => undefined);", "child.stdin.write(`${question} ${JSON.stringify(file)}\\n`);\n          void child.stdin.flush();"),
    "the helper has the usual number of threads": (REACH, ", UV_THREADPOOL_SIZE: String(mostThreads)", ""),
    "a missing file never answers": (HELPER, "    .catch(() => fs.promises.stat(file))\n    .catch(() => undefined);", "    .catch(() => new Promise(() => undefined));"),
    "the helper answers without a look": (HELPER, "if (file !== proof) await touch(file);", "void touch;"),
    "the engine program has no helper": (MAIN, "process.argv[2] === reachMode", "process.argv[2] === `${reachMode}-x`"),
    "a program in a silent folder is looked at": (LAYER, "silent.has(place) ? undefined : targetOf(on, place)", "targetOf(on, place)"),
    "the second undo replaces the first": (JOURNAL, "one === undefined ? other :", "one !== undefined ? other :"),
    "an undo for all shrinks to the profiles of the other": (JOURNAL, "one.onlyOn === undefined || other.onlyOn === undefined ? undefined : [...new Set([...one.onlyOn, ...other.onlyOn])]", "[...new Set([...(one.onlyOn ?? []), ...(other.onlyOn ?? [])])]"),
    "a missing folder ends a waiting undo": (CONFIGURATOR, " || (seen._tag === \"Absent\" && !seen.directory && !isAsked)", ""),
    "a missing folder also stops the user": (CONFIGURATOR, "!seen.directory && !isAsked)", "!seen.directory)"),
    "an unreadable file ends a waiting undo": (CONFIGURATOR, "seen._tag === \"Unreadable\" || (seen", "(seen"),
    "a waiting undo is tried once": (CONFIGURATOR, "        if (yield* settle) return;\n", "        yield* settle;\n        return;\n"),
    "a click tries nothing": (CONFIGURATOR, "Effect.flatMap(held.settle(true), (isSettled)", "Effect.flatMap(Effect.succeed(false), (isSettled)"),
    "a program that met a silent folder counts as failed": (CONFIGURATOR, "const seen = yield* unlessSilent(look(vendor, destination));\n        if (seen === undefined)", "const seen = Option.getOrUndefined(yield* Effect.option(look(vendor, destination)));\n        if (seen === undefined)"),
    "a system error of a lost drive is a crash": (FILES, "isLost(defect) ? Effect.fail(new Silent({ file })) : Effect.die(defect)", "Effect.die(defect)"),
}
