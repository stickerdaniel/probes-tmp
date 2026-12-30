DISPATCH = 'apps/engine/src/dispatch.ts'
ACTIONS = 'apps/engine/src/actions.ts'
RECONCILE = 'apps/engine/src/bridge/reconcile.ts'
REGISTRY = 'packages/actions/registry.ts'
KERNEL = 'packages/core/kernel.ts'
JOURNAL = 'packages/core/journal.ts'
LOOKUP = 'apps/engine/test/lookup-integration.ts'


def engine(file, named):
    return f'; cd apps/engine && bun test --timeout 60000 ./src/{file} -t "{named}"'


def check(named):
    return engine('attempt-check.test.ts', named)


def table(named):
    return engine('bridge/reconcile.test.ts', named)


SETTLE = 'if (value !== null) yield* journal.settle(id, { outcome: "committed", value }, "succeeded")'
LOOK = 'const { value } = yield* asked(acting, tool, account, journal, ({ lookUp }) => lookUp(tool, lookup));'
NAMED = 'attemptList, attemptCheck, toolCall, catalogList'
UNNAMED = 'attemptList, toolCall, catalogList'

F = {
    'sends the write again in place of the lookup': (DISPATCH, LOOK, 'const { value } = yield* asked(acting, tool, account, journal, ({ dispatch }) => dispatch({ tool, input: { conversation: "c-1", text: "hello" } }));', check('settles it with the id')),
    'settles without the value': (DISPATCH, SETTLE, SETTLE.replace('"committed", value }', '"committed", value: null }'), check('settles it with the id')),
    'reads again after the write is settled': [(DISPATCH, 'found.tool === null || found.attempt.state !== "maybe_committed"', 'found.tool === null', check('settles it with the id')), (ACTIONS, 'if (before.state !== "maybe_committed") return before;', '')],
    'looks up by text': (LOOKUP, 'messages.find((held) => held.request === request)', 'messages.find((held) => held.text === "hello")', check('also beside another one with the same text')),
    'settles a missing message without a value': (DISPATCH, SETTLE, SETTLE.replace('if (value !== null) ', ''), check('leaves it unclear when the site has no message')),
    'settles a missing message as rejected': (DISPATCH, SETTLE, 'yield* journal.settle(id, value === null ? { outcome: "rejected" } : { outcome: "committed", value }, "succeeded")', check('leaves it unclear when the site has no message')),
    'answers a failed read with the state': (DISPATCH, LOOK, 'const { value } = yield* asked(acting, tool, account, journal, ({ lookUp }) => lookUp(tool, lookup)).pipe(Effect.orElseSucceed(() => ({ value: null })));', check('answers a failed read with its error')),
    'reads the site while its wait runs': (LOOKUP, 'return wait === undefined ? Effect.fail', 'return wait !== undefined || wait === undefined ? Effect.fail', check('answers a failed read with its error')),
    'fails the second of two checks': (DISPATCH, 'Effect.catchTag("NotSettleable", () => Effect.void), ', '', check('answers both of two checks at once')),
    'lets a read write': (KERNEL, 'if (!free) return refuse(new CallRefused({ operation }));', 'if (!free && !mutation) return refuse(new CallRefused({ operation }));', check('cannot send through the lookup')),
    'asks an integration that has no lookup': (DISPATCH, 'if (lookup === undefined) return;', '', check('answers with the stored state when the integration')),
    'reads for a write that still runs': [(DISPATCH, 'found.tool === null || found.attempt.state !== "maybe_committed"', 'found.tool === null || found.attempt.state === "committed"', check('answers with the state of a write that still runs')), (ACTIONS, 'if (before.state !== "maybe_committed") return before;', '')],
    'hides why a read is refused': (ACTIONS, 'yield* (yield* PlatformDispatcher).check(request, caller);', 'yield* Effect.ignore((yield* PlatformDispatcher).check(request, caller));', check('answers AccountPaused for a paused account')),
    'asks for a deleted account': (DISPATCH, ' && held.state !== "deleting" && held.state !== "erased"', '', check('for an account that is deleted')),
    'needs the integration of the account': (DISPATCH, 'Option.getOrUndefined(installed.integrationOf(row.integration))?.lookup?.(write)', 'Option.getOrThrow(installed.integrationOf(row.integration)).lookup?.(write)', check('after the integration left')),
    'shows an attempt to another caller by its id': (JOURNAL, 'SELECT tool, account, attempt, settled_at FROM claim WHERE id = ${claim} AND scope = ${scope}`', 'SELECT tool, account, attempt, settled_at FROM claim WHERE id = ${claim}`', check('answers another caller as for an id')),
    'shows an attempt to another caller by its intent': (JOURNAL, 'FROM claim WHERE account = ${account} AND scope = ${scope} AND intent = ${intent}`,\n      ([row]) => Option.map(Option.fromNullishOr(row), ({ id, tool,', 'FROM claim WHERE account = ${account} AND intent = ${intent}`,\n      ([row]) => Option.map(Option.fromNullishOr(row), ({ id, tool,', check('answers another caller as for an id')),
    'keeps the answer of a caller that lost its right': (KERNEL, 'Effect.catch(verified(tool, effect, isWrite(binding) && Result.isSuccess(result) ? session.afterSend : session.authorities), (refusal) => withheld(claim, Effect.fail(refusal))),', 'Effect.void,', check('loses its right to write during the read')),
    'settles before the read': (DISPATCH, LOOK, 'yield* Effect.orDie(journal.settle(id, { outcome: "committed", value: null }, "succeeded"));\n            ' + LOOK, check('ends between the read and the record')),
    'takes a miss for an unreadable answer': (RECONCILE, 'if (answer.success === null) return { _tag: "NotFound" };', '', table('no post')),
    'takes an unreadable answer for a miss': (RECONCILE, '{ _tag: "Failed", error: "unreadable" }', '{ _tag: "NotFound" }', table('an answer with')),
    'takes a failure for a miss': (RECONCILE, 'return { _tag: "Failed", error: answer.failure };', 'return { _tag: "NotFound" };', table('an answer with')),
    'leaves the id of the write out of the value': (RECONCILE, 'encoded({ request, ...answer.success })', 'encoded({ request: "", ...answer.success })', table('a post')),
    'passes on a field that the contract lacks': (RECONCILE, 'value: encoded({ request, ...answer.success })', 'value: { ...(answer.success as {}), ...(encoded({ request, ...answer.success }) as {}) }', table('a post with a field that the contract lacks')),
    'returns no id by intent': (JOURNAL, '({ id, tool, attempt: decodeAttempt(attempt), settledAt: settled_at })', '({ tool, attempt: decodeAttempt(attempt), settledAt: settled_at })', '; cd packages/core && bun test --timeout 60000 ./dispatcher.test.ts -t "carries the time of the second recovery"'),
    'faces, schema without the action': (REGISTRY, NAMED, UNNAMED, engine('faces.test.ts', 'schema lists the actions')),
    'faces, F5 without the action': (REGISTRY, NAMED, UNNAMED, engine('faces.test.ts', 'F5: holds')),
    'client profiles without the action': (REGISTRY, NAMED, UNNAMED, engine('client-profiles.test.ts', 'a profile with desktop control off lists')),
    'grant actions without the action': (REGISTRY, NAMED, UNNAMED, engine('grant-actions.test.ts', 'is an MCP tool of every profile')),
    'policy without the action': (REGISTRY, NAMED, UNNAMED, engine('policy.test.ts', 'P13: is GrantDenied')),
    'registration without the action': (REGISTRY, NAMED, UNNAMED, engine('registration.test.ts', 'is named in no answer to another assistant')),
    'registry without the action': (REGISTRY, NAMED, UNNAMED, '; cd packages/actions && bun test --timeout 60000 ./registry.test.ts -t "F6: names who calls"'),
    'denies no caller without a right': (ACTIONS, 'const shown = readingWrites(caller, (fenced) => readAttempt(fenced, request, journal));', 'const shown = Effect.succeed({ state: "absent" as const });', engine('policy.test.ts', 'P13: is GrantDenied')),
}
