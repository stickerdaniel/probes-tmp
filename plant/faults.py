REACH = "apps/engine/src/clients/reach.ts"
HELPER = "apps/engine/src/clients/reach-helper.ts"
JOURNAL = "apps/engine/src/clients/journal.ts"
CONFIGURATOR = "apps/engine/src/clients/configurator.ts"
F = {
    "each name of a folder is asked": (REACH, "answers: (file) => Effect.flatMap(answersWithin(path.dirname(file)), (answered) => (answered ? answersWithin(file) : Effect.succeed(false))),", "answers: (file) => answersWithin(file),"),
    "only the folder is asked": (REACH, "(answered ? answersWithin(file) : Effect.succeed(false))", "Effect.succeed(answered)"),
    "the limit starts anew with each question": (REACH, "(yield* Effect.promise(() => asked.from)) + wait - Date.now()", "wait"),
    "the start of the helper counts": (REACH, "from: ready.then(() => Date.now())", "from: Promise.resolve(Date.now())"),
    "the start counts into the second of the page": (CONFIGURATOR, "(read) => Effect.andThen(settings.reach.ready, read)", "(read) => read"),
    "a helper with an open question ends": (REACH, "if (known.values().every(({ isAnswered }) => isAnswered)) restLater();", "restLater();"),
    "an open question does not keep the helper": (REACH, "    clearTimeout(rest);\n    helper.ask(path);", "    helper.ask(path);"),
    "a helper never ends": (REACH, "      resting?.helper.end();", "      void resting;"),
    "a dead helper is asked again": (REACH, "      if (current !== started) return;\n      current = undefined;", "      if (current !== started) return;"),
    "a dead helper leaves its questions open": (REACH, "      for (const path of [...known.keys()]) answered(path);\n", ""),
    "writing to a dead helper throws": (REACH, "void tell(`${last} ${JSON.stringify(file)}\\n`).catch(() => undefined);", "child.stdin.write(`${last} ${JSON.stringify(file)}\\n`);\n          void child.stdin.flush();"),
    "a missing file never answers": (HELPER, "    .catch(() => fs.promises.stat(file))\n    .catch(() => undefined);", "    .catch(() => new Promise(() => undefined));"),
    "the second undo replaces the first": (JOURNAL, "one === undefined ? other :", "one !== undefined ? other :"),
    "an undo for all shrinks to the profiles of the other": (JOURNAL, "one.onlyOn === undefined || other.onlyOn === undefined ? undefined : [...new Set([...one.onlyOn, ...other.onlyOn])]", "[...new Set([...(one.onlyOn ?? []), ...(other.onlyOn ?? [])])]"),
}
