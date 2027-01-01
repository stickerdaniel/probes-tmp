R="apps/engine/src/registry.ts"; D="apps/engine/src/registry-decision.ts"
F = {
 "off-ignored": (D, "return mayReplace || former.recipe === undefined", "return true || former.recipe === undefined"),
 "unread-held": (D, "return mayReplace || former.recipe === undefined", "return mayReplace"),
 "withdrawn-held": (D, "  if (former === undefined) {\n", "  if (former === undefined && !mayReplace && installed !== undefined && installed.line === line) return { needsNewerApp: false };\n  if (former === undefined) {\n"),
 "on-not-heard": ("apps/engine/src/actions.ts", "if (wanted.updates !== undefined && settings.updates) yield*", "if (false) yield*"),
 "connect-counts": (R, 'by === "person" ? asked : recent', 'by === "person" ? refreshed : recent'),
 "read-too-early": (R, "const { byPerson } = held;", "const byPerson = held.byPerson || (yield* Effect.orElseSucceed(shell.updates, () => false));"),
 "unknown-is-on": (R, "of ${id} waits.`), false)", "of ${id} waits.`), true)"),
 "press-needs-network": (R, "applied(decoded.success, byPerson)", "applied(decoded.success, byPerson && state.failure === undefined)"),
 "press-used-up": (R, "accepted.get(id) === version\n", "accepted.get(id) === version && accepted.delete(id)\n"),
 "assistant-told": ("apps/engine/src/catalog-actions.ts", "const round = isOwner ? yield* (yield* RecipeRegistry).round : Option.none();", "const round = yield* (yield* RecipeRegistry).round;"),
 "no-six-hours": (R, "const checkEvery = Duration.hours(6);", "const checkEvery = Duration.hours(600);"),
 "press-stays": (R, "      held.byPerson = false;\n", ""),
 "any-version-accepted": (R, "accepted.get(id) === version\n", "accepted.has(id)\n"),
 "no-time-limit": (R, "            Effect.timeout(settleWithin),\n", ""),
 "still-named-after-withdrawal": (R, "          else newer.delete(integration);\n", ""),
 "sign-in-not-heard": (R, "[...waiting, ...newer.keys()]", "[...waiting]"),
}
