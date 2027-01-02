a='apps/engine/src/author.ts'
e='apps/engine/src/authoring.ts'
s='apps/engine/src/lease.ts'
k='apps/engine/src/sign-in-kept.ts'
j='apps/engine/src/person-judgement.ts'
r='apps/engine/src/recordings.ts'
F = {
 'a refused question passes as a clear answer': (j, 'if (report === undefined || report._tag === "Denied") return { _tag: "Unanswered" };', 'if (report === undefined) return { _tag: "Unanswered" };\n  if (report._tag === "Denied") return clear;'),
 'a website that asks to wait counts as answered': (j, 'return { _tag: "Waits", until: report.until, untilOrigin: report.untilOrigin };', 'return clear;'),
 'a website that is down counts as another form': (s, 'reply.status < 500', 'reply.status < 600'),
 'a new sign-in passes as the one before the window': (s, 'doubt.before !== undefined && doubt.before.get(origin) === kept.get(origin)', 'true'),
 'another form always keeps the page closed': (j, 'return isSameSignIn ? clear : { _tag: "NewSignIn" };', 'return { _tag: "NewSignIn" };'),
 'a counter in a cookie reads as a new sign-in': (k, '(signing.length === 0 ? sent : signing)', 'sent'),
 'a window leaves no doubt': (s, '        doubts.set(account, doubt);\n', ''),
 'an unanswered question settles the doubt': (a, 'case "Unanswered":\n            return yield* Effect.fail(notSure(navigateNext));', 'case "Unanswered":\n            yield* doubt.settled;\n            return yield* Effect.fail(notSure(navigateNext));'),
 'the tab keeps an unknown answer': (s, 'if (standing !== "unknown") last = { page, standing };', 'last = { page, standing };'),
 'the tab asks a website that asked to wait': (s, '            if (report._tag === "Throttled") quietUntil = report.until;\n', ''),
 'the end of a recording cuts a running call': (s, 'return Effect.flatMap(leaves(account, Effect.succeed(chrome), leaveWithin), Fiber.join);', 'return chrome.end;'),
 'a cut start leaves its Chrome': (s, '          yield* recordsIn(account);\n          const chrome = yield* Effect.flatMap(Clock.currentTimeMillis, openChromeOf(account, { pause: noPause, records: true }));\n', '          const chrome = yield* Effect.flatMap(Clock.currentTimeMillis, openChromeOf(account, { pause: noPause, records: true }));\n          yield* recordsIn(account);\n'),
 'a cut recording ends the Chrome of a tool': (s, 'if (chrome.servesTools() || recordedTabs', 'if (recordedTabs'),
 'a readable session cookie goes unseen': (k, ' || signsIn(name))', ')'),
 'a cookie of a neighbour counts': (k, 'domain.startsWith(".") && host.endsWith(`.${named}`)', 'true'),
 'signed out counts as clear after a new sign-in': (j, '  if (report._tag === "Subject") {', '  if (report._tag === "SignedOut") return clear;\n  if (report._tag === "Subject") {'),
 'only the sign-in origin is judged': (e, 'const judged = [...answers].map(', 'const judged = [...answers].filter(([origin]) => origin === signInOrigin(recipe.value)).map('),
 'a tool at one origin ends the doubt': (s, 'return bindings.every(({ origin }) => doubt?.proven.has(origin))', 'return bindings.some(({ origin }) => doubt?.proven.has(origin))'),
 'the sign-ins of all origins are compared as one': (k, 'reaches(domain, new URL(origin).hostname)', '[...origins.keys()].some((each) => reaches(domain, new URL(each).hostname))'),
 'an origin without a known person counts as clear': (j, 'known === undefined ? "Unknown"', 'known === undefined ? "Expected"'),
 'the question counts as a running tool': (s, 'wanted.records ? Effect.flatMap(Clock.currentTimeMillis, opened) : Effect.map', 'Effect.map'),
 'a cut leaves the question running': (s, 'yield* wanted.records ? Effect.scoped(asked) : Effect.flatMap', 'yield* Effect.flatMap'),
 'the end waits for the question': (r, '          yield* questionCut(one);\n', ''),
 'the end cuts a running step': (r, 'one.isEnding && one.asks', 'one.isEnding'),
 'the shortest time to wait counts': (j, 'other.until - one.until', 'one.until - other.until'),
}
