V = 'apps/engine/src/events/delivered.ts'
U = 'apps/engine/src/events/surface.ts'
S = 'apps/engine/src/events/feed.ts'
W = 'packages/front/server.ts'
D = 'apps/engine/src/daemon.ts'
R = 'packages/actions/registry.ts'
TV = './apps/engine/src/events/delivered.test.ts'
TU = './apps/engine/src/events/surface.test.ts'
TW = './packages/front/server.test.ts -t "what a caller adds"'
TR = './packages/actions/registry.test.ts'
B = lambda name: f'{TU} -t "{name}"'
C = lambda name: f'{TV} -t "{name}"'
F = {
  'a read moves the first listen on the account': (V, 'if (subscription !== undefined) return listens.find((listen) => listen.subscription === subscription);', 'if (subscription !== undefined) return listens[0];', C('stays for a read that names no open listen')),
  'the place belongs to the registration and not to the listen': (V, 'if (subscription !== undefined) return listens.find((listen) => listen.subscription === subscription);', 'if (subscription !== undefined) return listens.at(-1);', C('moves by a read that names the listen')),
  'any read of a registration moves its listen': (V, 'session.isOneClient && ', '', C('stays on the private network')),
  'a read without a name moves one of two listens': (V, 'listens.length === 1', 'listens.length > 0', C('moves on stdio by a read without a name')),
  'every connection of a profile is one': (V, 'listen.session.id === session.id && ', '', C('stays for a read on another connection')),
  'each connection of a registration stands alone': (V, '{ id: `tailscale/${caller.issuer}/${caller.clientId}`', '{ id: `tailscale/${caller.issuer}/${caller.clientId}/${crypto.randomUUID()}`', C('belongs to one registration')),
  'listens on another account count too': (V, ' && isSameFeed(listen.feed, feed)', '', C('moves on stdio by a read without a name')),
  'an ended listen stays': (V, 'return () => void held.delete(listen);', 'return () => undefined;', C('ends with its listen alone')),
  'a place moves back': (V, ' && last.sequence >= reached.sequence', ' && last.sequence > Infinity', C('never moves back')),
  'a former log or grant still shows its place': (V, 'last !== undefined && last.logGeneration === now.logGeneration && last.grant === now.grant ? last.sequence', 'last !== undefined ? last.sequence', C('is gone under a new grant')),
  'a late read of a former log or grant counts': (V, '      if (last !== undefined && (last.logGeneration > reached.logGeneration || last.grant > reached.grant)) return;\n', '', C('is gone under a new grant')),
  'a subscription with a number is no name': (V, 'Schema.Union([Schema.String, Schema.Number])', 'Schema.String', C('a read names its listen')),
  'a read tells nothing to its listen': (U, '    (yield* Delivered).read(', '    void (yield* Delivered); void (', B('a read that names a listen')),
  'the head never shows the place of a listen': (U, 'delivered.at(session, feed, subscription, now)', 'undefined', B('a read that names a listen')),
  'the head ignores the name of the listen': (U, 'delivered.at(session, feed, subscription, now)', 'delivered.at(session, feed, "s-1", now)', B('a read that names a listen')),
  'an account without a right keeps its address': (U, 'visible: (_, target) => Effect.map(shown, (feeds) => feeds.has(target))', 'visible: () => Effect.succeed(true)', B('hold one address')),
  'a hidden account answers in its own way': (U, 'visible: (_, target) => Effect.map(shown, (feeds) => feeds.has(target))', 'visible: () => Effect.succeed(true)', B('answer a hidden account')),
  'a lost address is told to nobody': (U, 'const gone = !listed.isSubsetOf(now);', 'const gone = false;', B('hold one address')),
  'a returned address is told to nobody': (U, 'const back = [...now].some((uri) => registered.has(uri) && !listed.has(uri));', 'const back = false;', B('hold one address')),
  'the head has another type': (U, 'mimeType: "application/json"', 'mimeType: "text/plain"', B('give the head of the history')),
  'the head names the first kept place': (S, 'head: at(sequence), retained', 'head: at(retained), retained', B('give the head of the history')),
  'the owner reads as an assistant': (S, 'reader: { surface: "cli", principal: { entry: "owner" } }', 'reader: { surface: "mcp", principal: { entry: "stdio", profile: "default" } }', B('give the owner the whole account')),
  'a session is missing at the call': (D, 'Effect.provideService(ReadingSession, session), ', '', B('a read that names a listen')),
  'the front asks the caller about its views': (W, 'links.length === 0 && front.added !== undefined', 'front.added !== undefined', TW),
  'the front shows all that a caller adds': (W, 'front.added.visible(method, target)', 'Effect.succeed(true)', TW),
  'the front registers nothing of the caller': (W, 'if (front.added !== undefined) yield* front.added.register;', '', TW),
  'the read of events is for the owner alone': (R, '''  effect: "read",
  audience: "client",
  mcp: "client",
  payload: Schema.Struct({ account: Schema.String, after: Position }),''', '''  effect: "read",
  audience: "owner",
  mcp: "none",
  payload: Schema.Struct({ account: Schema.String, after: Position }),''', TR),
}
