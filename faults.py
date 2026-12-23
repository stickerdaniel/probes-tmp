import pathlib
import sys

DISPATCHER = "packages/core/dispatcher.ts"
RECIPE = "packages/core/recipe.ts"
ANSWERS = "apps/engine/src/answers.ts"
REPLAY = "packages/format/replay.ts"
CORE_EXECUTOR = "packages/core/executor.ts"
PAGE = "packages/browser/page.ts"
CHROME = "packages/browser/executor.ts"
LEASE = "apps/engine/src/lease.ts"
ROUTE = "packages/format/route.ts"

SUMMARY = "packages/format/summary.ts"
JOURNAL = "packages/core/journal.ts"
CONTROLS = "packages/contracts/controls.ts"
GRANT = "packages/core/grant.ts"

FAULTS = {
    "write-reserves-one": [(SUMMARY, 'declaration.effect === "write" ? 1 : 0', "0")],
    "day-counts-handoffs": [(JOURNAL, "const requests = roles.reduce((total, role) => total + role.attempts, 0);", "const requests = roles.reduce((total, role) => total + role.handoffs, 0);")],
    "class-counts-repeats": [("packages/core/journal.ts", "role.weight * role.multiplicity;", "role.weight * role.multiplicity * Math.max(1, role.attempts / Math.max(1, role.handoffs));")],
    "selector-ignored": [("apps/engine/src/dispatch.ts", "const chosen = account ?? (", "const chosen = (yield* source.current)[0]?.account ?? account ?? (")],
    "mirror-age-zero": [(DISPATCHER, "now < held.value.readAt + rule.maxAgeMs", "now < held.value.readAt")],
    "fresh-ignored": [(DISPATCHER, "const fresh = split.success.controls.fresh === true;", "const fresh = false;")],
    "null-name-dropped": [(RECIPE, "return { author: author === null ? null : { id: author, name } };", 'return { author: author === null || name === null ? null : { id: author, name } };')],
    "self-unknown": [(RECIPE, "authorshipOf(entity, row, subject)", "authorshipOf(entity, row, undefined)")],
    "chrome-before-mirror": [(DISPATCHER, "        if (Option.isSome(answer)) {\n", "        yield* Effect.ignore(Effect.scoped(lease.acquire(binding.origin)));\n        if (Option.isSome(answer)) {\n")],
    "fresh-falls-back": [(DISPATCHER, "        if (Result.isFailure(admitted)) return yield* Effect.fail(toolErrorOf(admitted.failure));\n        const claim = admitted.success.claim.id;\n        return yield* leased(binding, claim, (gate, spent) =>\n          Effect.gen(function* () {\n            const ran = yield* sorted(handedOff(claim, readTask", "        if (Result.isFailure(admitted)) {\n          const kept = yield* answered(binding, cached);\n          if (Option.isSome(kept)) return { value: yield* fitted(kept.value.body), observation: { source: \"mirror\", readAt: kept.value.readAt, attribution: kept.value.attribution } } satisfies Dispatched;\n          return yield* Effect.fail(toolErrorOf(admitted.failure));\n        }\n        const claim = admitted.success.claim.id;\n        return yield* leased(binding, claim, (gate, spent) =>\n          Effect.gen(function* () {\n            const ran = yield* sorted(handedOff(claim, readTask")],
    "former-id-stored": [(RECIPE, "owns: (value, key) => isObject(value) && textOf(own(value, entity.key) ?? null) === key,", "owns: (value) => isObject(value),")],
    "age-zero-stored": [(RECIPE, "entity === undefined || maxAge === 0 || field", "entity === undefined || field"), (RECIPE, "maxAgeMs: maxAge * 1000,", "maxAgeMs: (maxAge || 300) * 1000,")],
    "write-invalidates-nothing": [(RECIPE, "...(writeOperation.declaration.invalidates === undefined\n            ? {}", "...(writeOperation.declaration.invalidates !== null\n            ? {}")],
    "late-fill-stored": [(DISPATCHER, "(storable) => (storable ? store.update", "(storable) => (storable || true ? store.update"), (ANSWERS, "if (!storable) return;", "")],
    "cursor-dropped": [(RECIPE, "declaration.paging.slot === name ? cursor : undefined", "declaration.paging.slot === name ? undefined : undefined")],
    "coverage-never": [(ANSWERS, "if (closed === undefined || !pass.steady) return;", "return;")],
    "coverage-from-end-page": [(ANSWERS, "if (closed === undefined || !pass.steady) return;", "if (fill.page.issued !== undefined || !pass.steady) return;")],
    "link-path-unchecked": [(REPLAY, 'if (target.pathname !== sent.pathname) return Result.fail("UpstreamChanged");', "")],
    "link-argument-unchecked": [(REPLAY, 'if (!sameJson(fixed(sent), fixed(target))) return Result.fail("UpstreamChanged");', "")],
    "link-origin-unchecked": [(REPLAY, 'if (target.origin !== sent.origin) return Result.fail("OriginDenied");', "")],
    "link-plus-raw": [(REPLAY, "url.searchParams.append(name, value);", "url.search += `${url.search === \"\" ? \"\" : \"&\"}${name}=${value}`;")],
    "generation-unchecked": [(REPLAY, " || bound.generation !== binding.generation", "")],
    "cooldown-lost": [(DISPATCHER, "return until === undefined ? Effect.void : coolDown(binding, until);", "return until === undefined ? Effect.void : Effect.void;")],
    "redirect-followed": [("packages/browser/page.ts", 'redirect: "manual"', 'redirect: "follow"')],
    "details-before-cap": [("packages/core/executor.ts", "    if (keys.length > cap) return yield* new UpstreamChanged({ operation: request.operation });\n    return yield* Effect.forEach(keys, (key) => readWith(detail, key));", "    const details = yield* Effect.forEach(keys.slice(0, cap), (key) => readWith(detail, key));\n    if (keys.length > cap) return yield* new UpstreamChanged({ operation: request.operation });\n    return details;")],
    "limited-by-status-alone": [(RECIPE, "Object.entries(equal).every(([pointer, operand]) => {", "reply.status === 429 || Object.entries(equal).every(([pointer, operand]) => {")],
    "limited-by-any-token": [(RECIPE, "return observed !== undefined && expected !== undefined && sameJson(observed, expected);", 'return observed !== undefined && expected !== undefined && (typeof observed === "string" || sameJson(observed, expected));')],
    "unknown-write-again": [(DISPATCHER, 'if (_tag === "Duplicate") return', 'if (_tag === "Duplicate" && claim.outcome !== "maybe_committed") return')],
    "browser-cache-used": [(PAGE, 'cache: "no-store"', 'cache: "default"')],
    "lookup-route-unchecked": [(ROUTE, 'if (values.length > 0 && (segment === "." || segment === "..")) return Result.fail(new RouteRefused({ reason: "dotSegment" }));', ""), (ROUTE, 'return url.pathname === path ? Result.succeed(url) : Result.fail(new RouteRefused({ reason: "reinterpreted" }));', "return Result.succeed(url);")],
    "cookie-header-unnamed": [(CHROME, "new UpstreamChanged({ operation, derived: header }) : unavailable", "new UpstreamChanged({ operation }) : unavailable")],
    "new-document-used": [(CHROME, "        if (now.loaderId !== anchor.loaderId) return yield* changed;\n        return anchor.context;", "        return now.loaderId === anchor.loaderId ? anchor.context : yield* world(now.id);")],
    "retired-chrome-used": [(CHROME, "if (current.value.directory !== anchor.generation) return yield* changed;", "")],
    "send-in-any-document": [(CHROME, "{ expression: expressionOf(request), uniqueContextId: context, awaitPromise: true, returnByValue: true }", "{ expression: expressionOf(request), awaitPromise: true, returnByValue: true } as never"), (PAGE, 'if (Reflect.get(globalThis, "ownmcpBinding") !== true) return { kind: "stale" };', "")],
    "reader-of-another-account": [(CHROME, 'if (outcome.status >= 200 && outcome.status < 300 && request.subject !== undefined && "reply" in request.subject && (', 'if (outcome.status < 0 && request.subject !== undefined && "reply" in request.subject && ('), (RECIPE, "if (subject !== undefined && selected(readBody(reply.body), subject) !== context.subject)", "if (subject !== undefined && context.subject === undefined)")],
    "writer-of-another-account": [(CHROME, 'if (request.subject !== undefined && "provider" in request.subject && outcome.status === request.subject.mismatch) return yield* changed;', ""), (RECIPE, "if (reply.status === operation.declaration.condition?.mismatch) return yield* new SessionChanged({ account: context.account });", "")],
    "write-on-next-chrome": [(LEASE, "write: (request) => running.withPermit(ending(executor.write(request))) };", "write: (request) => Effect.catchTag(running.withPermit(ending(executor.write(request))), 'ReplyLost', () => Effect.flatMap(Effect.orDie(Effect.andThen(end, chromeOf(request.account))), (chrome) => [...chrome.executors.values()][0]?.write(request) ?? Effect.never)) };")],
    "detail-read-twice": [(CORE_EXECUTOR, "Effect.flatMap(readWith(lookup, input), (key) => readWith(read, key));", "Effect.flatMap(readWith(lookup, input), (key) => Effect.andThen(readWith(read, key), readWith(read, key)));")],
    "body-limit-early": [(PAGE, "if (size > request.ceiling)", "if (size >= request.ceiling)")],
    "body-not-cancelled": [(PAGE, "        await reader?.cancel();\n", "")],
    "stored-above-limit": [(DISPATCHER, "const value = yield* fitted(ran.success.value, binding.rows);", "const value = ran.success.value;"), (DISPATCHER, 'return { value, observation: { source: "live",', 'return { value: yield* fitted(value, binding.rows), observation: { source: "live",')],
    "row-limit-late": [(DISPATCHER, "rows: 5_000", "rows: 5_001")],
    "result-counted-in-characters": [(DISPATCHER, "bytesOf(JSON.stringify(value)) > ceilings.resultBytes", "JSON.stringify(value).length > ceilings.resultBytes")],
    "late-page-request-kept": [(PAGE, 'cache: "no-store", signal }', 'cache: "no-store" }')],
    "equal-write-of-any-profile": [(JOURNAL, "AND scope = ${scope} AND operation = ${operation} AND identity", "AND operation = ${operation} AND identity")],
    "chrome-before-duplicate": [(DISPATCHER, "        const { live, token } = binding.task;\n        if (!carries(", "        const { live, token } = binding.task;\n        yield* Effect.ignore(Effect.scoped(lease.acquire(binding.origin)));\n        if (!carries(")],
    "running-repeat-unknown": [(DISPATCHER, "          yield* Deferred.await(running);\n          return yield*", "          return yield*")],
    "alias-is-another-write": [(DISPATCHER, "identityOf(binding.canonical?.(content) ?? content)", "identityOf({ ...(binding.canonical?.(content) ?? content), tool })")],
    "unsent-write-unknown": [(JOURNAL, "UPDATE claim SET outcome = 'maybe_committed', settled_at = COALESCE", "UPDATE claim SET state = 'dispatched', outcome = 'maybe_committed', settled_at = COALESCE"), (JOURNAL, "FROM claim WHERE state = 'dispatched' AND outcome IS NULL`;\n      for (const { id, account, attempt } of unknown)", "FROM claim WHERE state IN ('claimed', 'dispatched') AND outcome IS NULL`;\n      for (const { id, account, attempt } of unknown)")],
    "rejected-write-sent-again": [(JOURNAL, "      const unknown = yield* sql<{ readonly id: string; readonly account: string; readonly attempt: string }>`SELECT id", "      yield* sql`UPDATE claim SET state = 'claimed', outcome = NULL WHERE state = 'settled' AND outcome = 'rejected'`;\n      const unknown = yield* sql<{ readonly id: string; readonly account: string; readonly attempt: string }>`SELECT id")],
    "start-without-fence": [("apps/engine/src/engine.ts", '    if (fence._tag === "Held") return yield* new EngineFenced({ fence: fenceIn(data), reason: "another engine or a browser profile reset holds it" });\n', "")],
    "write-hint-dropped": [("packages/core/catalog.ts", "const write = { readOnlyHint: false, destructiveHint: true,", "const write = { readOnlyHint: false, destructiveHint: false as never,")],
    "intent-ignores-text": [(JOURNAL, "(row.identity !== identity || row.operation !== operation)", "row.operation !== operation")],
    "intent-ignores-operation": [(JOURNAL, "(row.identity !== identity || row.operation !== operation)", "row.identity !== identity")],
    "intent-length-unchecked": [(CONTROLS, "if (intentId !== undefined && !isIntentId(intentId)) return refused(", "if (intentId !== undefined && typeof intentId !== \"string\") return refused(")],
    "surrogate-accepted": [(CONTROLS, 'value.isWellFormed() ? Result.succeed(value) : refused("The input holds a string with a lone surrogate.", path)', "Result.succeed(value)")],
    "command-line-intent-dropped": [("apps/engine/src/catalog-projection.ts", "const controls = { ...(intentId === undefined ? {} : { intentId }), ", "const controls = { ")],
    "owner-shares-local": [(GRANT, 'export const ownerScope = "local-user/local";', 'export const ownerScope = "local";')],
    "profiles-share-scope": [(GRANT, "      return principal.profile;", '      return "default";')],
    "exception-ignored": [(GRANT, " || entryOf(grant, resource)?.exceptions.includes(tool.name) === true", "")],
    "read-level-writes": [(GRANT, 'return effect === "read" || level === "readWrite";', "return true;")],
    "grant-unchecked-at-send": [(DISPATCHER, 'fenced(tool, "write", (notAfter) =>\n            handedOff(', "session.authorities((_, notAfter) =>\n            handedOff(")],
    "locked-journal-reads-absent": [("apps/engine/src/platform.ts", 'Effect.flatMap(device.status, ({ readiness }) => (readiness === "absent" ? Effect.succeed(absent)', 'Effect.flatMap(device.status, ({ readiness }) => (readiness !== "ready" ? Effect.succeed(absent)')],
    "mirror-of-first-account": [(ANSWERS, "handles.borrow(account, ({ mirror }) => mirror.get(entity, key))", 'handles.borrow("a", ({ mirror }) => mirror.get(entity, key))')],
    "erasure-not-resumed": [("apps/engine/src/daemon.ts", "for (const account of new Set((yield* fence.pending).map((row) => row.account))) {", "for (const account of new Set((yield* fence.pending).map((row) => row.account).slice(1))) {")],
    "fence-not-flushed": [("packages/mirror/store.ts", '{ set: "PRAGMA synchronous = FULL", read: "PRAGMA synchronous", expected: 2 }', '{ set: "PRAGMA synchronous = OFF", read: "PRAGMA synchronous", expected: 0 }')],
    "storage-not-partitioned": [("packages/browser/supervisor.ts", '  "--disable-background-networking",\n', '  "--disable-background-networking",\n  "--disable-features=ThirdPartyStoragePartitioning",\n')],
    "listed-files": [("package.json", "./apps/engine/test/fixture/*.ts", "./apps/engine/test/fixture/reads.ts ./apps/engine/test/fixture/paging.ts ./apps/engine/test/fixture/origin.ts")],
    "erasure-keeps-key": [("packages/mirror/erase.ts", "      for (const part of selection) {\n", '      for (const part of selection) {\n        if (part === "credential") continue;\n')],
    "locked-store-stops-start": [("apps/engine/src/platform.ts", "(account) => Effect.exit(mirror.handles.borrow(account, () => Effect.void))", "(account) => Effect.orDie(mirror.handles.borrow(account, () => Effect.void))")],
    "chrome-before-journal": [("apps/engine/src/dispatch.ts", "        return yield* journals.use((journal) =>\n", '        yield* Effect.ignore(Effect.scoped(leases.leaseOf(chosen).acquire("http://127.0.0.1:8787")));\n        return yield* journals.use((journal) =>\n')],
    "profile-dropped-at-start": [("apps/engine/src/lease.ts", "          const layout = accountLayout(data, account);", "          const layout = { ...accountLayout(data, account), profile: `${accountLayout(data, account).profile}-${process.hrtime.bigint()}` };")],
    "paused-account-unlisted": [("apps/engine/src/accounts.ts", 'enrolled.map(({ account, integration }) => ({ kind: "account", account, integration }))', 'enrolled.filter(({ paused }) => !paused).map(({ account, integration }) => ({ kind: "account", account, integration }))')],
    "open-write-sent-again": [(JOURNAL, "      const unknown = yield* sql<{ readonly id: string; readonly account: string; readonly attempt: string }>`SELECT id", "      yield* sql`UPDATE claim SET state = 'claimed' WHERE state = 'dispatched' AND outcome IS NULL`;\n      const unknown = yield* sql<{ readonly id: string; readonly account: string; readonly attempt: string }>`SELECT id")],
    "receipt-invented": [(JOURNAL, "UPDATE claim SET outcome = 'maybe_committed', settled_at = COALESCE", "UPDATE claim SET state = 'settled', outcome = 'committed', settled_at = COALESCE")],
    "attempt-of-another-account": [(JOURNAL, "FROM claim WHERE account = ${account} AND scope = ${scope} AND intent = ${intent}`", "FROM claim WHERE scope = ${scope} AND intent = ${intent}`")],
    "repeat-of-another-account": [(JOURNAL, "target.account !== account || ", "")],
    "repeat-of-open-write": [(JOURNAL, 'target.state !== "settled" || ', "")],
    "send-without-marker": [(JOURNAL, "Effect.flatMap(marked(claim, occurrence, tool), (account)", 'Effect.flatMap(Effect.catchCause(marked(claim, occurrence, tool), () => Effect.map(claimById(claim), (row) => row?.account ?? "")), (account)')],
    "any-2xx-is-success": [(RECIPE, 'if (outcomes.size !== 1 || only === undefined || only === "unknown") {', 'if ((reply.status < 200 || reply.status > 299) && (outcomes.size !== 1 || only === undefined || only === "unknown")) {')],
    "running-write-not-matched": [(JOURNAL, "(state IN ('claimed', 'dispatched') OR (state = 'settled'", "((state = 'settled'")],
    "open-write-refunded": [(JOURNAL, "        yield* freed(id);\n        yield* bumpFences(id, account);", "        yield* unspent(id, account, {});\n        yield* freed(id);\n        yield* bumpFences(id, account);")],
    "list-without-plain-writes": [(JOURNAL, "AND tool = ${tool} AND effect = 'write' ORDER", "AND tool = ${tool} AND effect = 'write' AND intent IS NOT NULL ORDER")],
    "wrong-conversation": [(ROUTE, 'encodeURIComponent(pending.shift() ?? "")', 'encodeURIComponent((pending.shift() ?? "").replace(/^c-2$/u, "c-1"))')],
    "deadline-early": [(DISPATCHER, "timeMs: 60_000", "timeMs: 56_000")],
    "write-reply-lost": [(DISPATCHER, "return { value: yield* fitted(ran.success), attemptId: claim };", "return yield* Effect.fail(outcomeUnknown);")],
    "resumed-write-charged-again": [(JOURNAL, "if (found !== undefined) return resolved(found);", 'if (found !== undefined) {\n            if (found.state === "claimed") for (const role of reservationsOf(admission)) yield* debit(account, "class", role.class, budgetFor(budgets, role).classWindow(now).start, classUnitsOf(role));\n            return resolved(found);\n          }')],
    "command-line-attempt-absent": [("apps/engine/src/cli.ts", "return yield* call(name, input);", 'const answer = yield* call(name, input);\n      return name === "attempt show" ? { state: "absent" } : answer;')],
    "chrome-kill-skipped": [("apps/engine/test/fixture/harness.ts", 'process.kill(generation.pid, "SIGKILL");', "")],
    "front-log": [
        ("apps/engine/test/browsers.ts", 'import { frontWindow, leavesScreen, onScreen } from "../../../packages/browser/test/on-screen.ts";', 'import { frontWindow, leavesScreen, onScreen } from "../../../packages/browser/test/on-screen.ts";\nimport { frontLater, frontLog } from "./front-log.ts";\n\nconst logging = process.env["FRONT_LOG"] === "1";'),
        ("apps/engine/test/browsers.ts", "  const windowsOver = ({ lease, watch }: AccountEngine) => ({", """  const logged = <A extends { readonly raise: Effect.Effect<void> }>(opened: A): A =>
    logging
      ? {
          ...opened,
          raise: Effect.gen(function* () {
            frontLog("before raise");
            yield* opened.raise;
            frontLog("right after raise");
            frontLater("after raise", [1_000]);
          }),
        }
      : opened;

  const windowsOver = ({ lease, watch }: AccountEngine) => ({"""),
        ("apps/engine/test/browsers.ts", "      const exit = await Effect.runPromiseExit(Scope.provide(lease.window(account, origin), scope));\n      return { opened: Exit.isSuccess(exit) ? exit.value : undefined,", """      if (logging) frontLog(`before the window of ${account}`);
      const exit = await Effect.runPromiseExit(Scope.provide(lease.window(account, origin), scope));
      if (logging) console.log(`FRONT the Chrome of the window of ${account} is ${lastOf(watch.watched()).pid}`);
      if (logging) frontLater(`after the window of ${account}`, [0, 1_000, 5_000]);
      return { opened: Exit.isSuccess(exit) ? logged(exit.value) : undefined,"""),
        ("apps/engine/src/lease.ts", 'chrome.call("Target.activateTarget", { targetId: latest })', 'Effect.map(Effect.exit(chrome.call("Target.activateTarget", { targetId: latest })), (exit) => console.log(`FRONT activateTarget ${latest}: ${exit._tag}`))'),
    ],
}


def plant(root, name):
    for file, old, new in FAULTS[name]:
        path = root / file
        text = path.read_bytes().decode()
        if text.count(old) != 1:
            raise SystemExit(f"{name}: {file} holds the text {text.count(old)} times")
        path.write_bytes(text.replace(old, new).encode())


if __name__ == "__main__":
    plant(pathlib.Path(sys.argv[1]), sys.argv[2])
