J = 'packages/core/journal.ts'
K = 'packages/core/kernel.ts'
C = 'packages/contracts/errors.ts'
R = 'packages/browser/authoring/runner.ts'
CORE = './packages/core/dispatcher.test.ts ./packages/core/journal.test.ts ./packages/core/recipe.test.ts'
PAGE = './packages/browser/authoring/runner.test.ts'
INVALID = '      if (repeated === undefined || repeated.fingerprint !== fingerprint) return { _tag: "Unusable", reason: "invalidRepeat" };\n'
OPEN = '      if (repeated.state !== "settled") return { _tag: "RepeatOpen", attempt: repeated.id };\n'
F = {
 'kernel dies on the refusal': (K, '  "RepeatOpen",\n', '', CORE),
 'a refused settled attempt counts as open': (J, 'if (target.state !== "settled") return yield* new RepeatOpen', 'if (target.outcome !== "committed") return yield* new RepeatOpen', CORE),
 'a repeat on its way is refused and not shared': (J, 'row?.outcome === "maybe_committed"', 'row?.state === "dispatched"', CORE),
 'an open foreign attempt is named': (J, 'target.scope !== scope || ', '(target.state === "settled" && target.scope !== scope) || ', CORE),
 'page: the state is read before the content': (J, INVALID + OPEN, OPEN.replace('if (repeated.state', 'if (repeated !== undefined && repeated.state') + INVALID, CORE + ' ' + PAGE),
 'page: the refusal reads as maybe sent': (R, 'refused(cause, "not-started", {', 'refused(cause, "unknown", {', PAGE),
 'the next action is check_outcome': (C, 'without repeatOf.`),\n    next: () => ({ kind: "ask_before_new_attempt" }),', 'without repeatOf.`),\n    next: checkOutcome,', './packages/contracts/errors.test.ts'),
 'the window takes it as surely not arrived': ('apps/desktop/src/effect/catalog.ts', '"OutcomeUnknown", "AttemptOpen", "UpstreamChanged"', '"OutcomeUnknown", "UpstreamChanged"', './apps/desktop/src/effect'),
 'a view shows an empty sentence': ('packages/front/sentence.ts', 'AttemptOpen: assistantKnows,', 'AttemptOpen: () => "",', './packages/front'),
}
F['page: next names the open attempt'] = (R, 'after: input.after })) : refuse(cause)', 'after: cause.attempt })) : refuse(cause)', PAGE)
