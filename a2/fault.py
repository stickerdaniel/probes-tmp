import sys
c = "apps/engine/src/clients/configurator.ts"
a = "apps/engine/src/actions.ts"
faults = {
    "place": (c, "yield* Effect.catchCause(journal.remember(osUser, client.id, alias, current), () => Effect.void)", "yield* Effect.void"),
    "limit": (c, "Effect.timeoutOption(contentsIn(file), settings.formerWait ?? formerWait)", "Effect.asSome(contentsIn(file))"),
    "late": (c, 'if (Option.isNone(contents) || contents.value._tag === "Unreadable") return [undefined];', 'if (Option.isNone(contents) || contents.value._tag === "Unreadable") return [];'),
    "remember": (c, "Effect.catchCause(journal.remember(osUser, client.id, alias, current), () => Effect.void)", "Effect.orDie(journal.remember(osUser, client.id, alias, current))"),
    "older": ("apps/engine/src/clients/journal.ts", " UNION SELECT path FROM operation WHERE ${known}", ""),
    "turns": (a, '      { concurrency: "unbounded" },\n', ""),
    "open": (a, "Option.exists(yield* profiles.find(id), ({ disconnected }) => disconnected === true)", "Option.isSome(yield* profiles.find(id))"),
    "undo": (a, "({ profilesIn }) => entriesIn(profilesIn)", "({ formerProfilesIn }) => entriesIn(formerProfilesIn)"),
    "rights": ("apps/engine/src/account-actions.ts", "changed(account, Effect.flatMap(AccountData, ({ relabel }) => relabel(account, label)))", "Effect.flatMap(Effect.flatMap(AccountData, ({ relabel }) => relabel(account, label)), (step) => answerOf(account, step))"),
    "listing": ("packages/actions/registry.ts", 'mcp: "desktopControl",\n  payload: Schema.Struct({ ...AccountRequest.fields, label: AccountLabel })', 'mcp: "none",\n  payload: Schema.Struct({ ...AccountRequest.fields, label: AccountLabel })'),
    "deleting": ("apps/engine/src/account-data.ts", 'return Effect.succeed({ _tag: "Refused", reason: "deleting" });\n              case "Erased"', 'return labelled(account, kept, label);\n              case "Erased"'),
    "length": ("packages/actions/registry.ts", "label: AccountLabel })", "label: Schema.String })"),
    "record": (a, 'recorded(labelAccount(account, label), changedAccount, (outcome) => ({ action: "account label", target: account, outcome }))', "labelAccount(account, label)"),
    "cancelled": ("packages/actions/registry.ts", "cancelled: 5,", "cancelled: 0,"),
    "waiting": ("packages/actions/registry.ts", "waiting: 6,", "waiting: 0,"),
    "failure": ("packages/actions/registry.ts", "connectExits[state], failure: 1 }", "connectExits[state], failure: 6 }"),
    "follow": ("apps/engine/src/cli.ts", 'reply.state !== "opening") return', 'reply.state === "opening") return'),
    "reply": ("packages/actions/cli.ts", "return exits?.reply(result) ?? 0;", "return 0;"),
    "forms": ("apps/engine/src/cli.ts", ' && (input.form ?? "start") === "start"', ""),
}
file, old, new = faults[sys.argv[1]]
text = open(file).read()
assert text.count(old) == 1, (sys.argv[1], text.count(old))
open(file, "w").write(text.replace(old, new))
