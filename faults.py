C='apps/engine/src/companion.ts'
D='apps/engine/src/daemon.ts'
H='apps/engine/src/native-host.ts'
P='packages/protocol/interface.ts'
TC='apps/engine/src/companion.test.ts'
TD='apps/engine/src/companion-daemon.test.ts'
TH='apps/engine/src/native-host.test.ts'
TP='packages/protocol/interface.test.ts'
F={
 '1 ends at a zero byte':(H,'for await (const chunk of duplex.readable) await write(chunk);','for await (const chunk of duplex.readable) await write(chunk.subarray(0, chunk.includes(0) ? chunk.indexOf(0) : chunk.length));',TH),
 '1 one piece of each chunk':(H,'offset < chunk.length; offset += piece','offset < Math.min(piece, chunk.length); offset += piece',TH),
 '2 takes any first argument':(H,'isExtensionOrigin(origin) ? await','origin !== undefined ? await',TH),
 '4 forgets what came before the link':(H,'      linked = true;\n','      linked = true;\n      held.length = 0;\n',TH),
 '4 no bound before the link':(H,'if (!linked && size > heldBeforeLink) return "overflowed";\n','',TH),
 '4 ends at the bound':(H,'if (!(await within(taken.raised(), stallLimit))) return "stalled";','return "stalled";',TH),
 '4 pauses without a limit':(H,'if (!(await within(taken.raised(), stallLimit))) return "stalled";','await taken.raised();',TH),
 '5 no look at the program file':(H,'while (existsSync(program))','while (program !== "")',TH),
 '6 waits for the end of the link alone':(H,'reading.then((how) => (how === "ended" ? within(forwarded, flushLimit).then(() => how) : how)), answered','answered',TH),
 '6 flushes without a limit':(H,'within(forwarded, flushLimit).then(() => how)','forwarded.then(() => how)',TH),
 '6 no flush':(H,'(how === "ended" ? within(forwarded, flushLimit).then(() => how) : how)','how',TH),
 '7 ends before the last bytes':(H,'for await (const chunk of duplex.readable) await write(chunk);','for await (const chunk of duplex.readable) void write(chunk);',TH),
 '9 no branch for the route':(D,'            case "companion":\n              return yield* (yield* Companions).take(continued, routed.value.origin);\n','            case "companion":\n',TD),
 '9 takes further words':(P,'others.length === 0 && isExtensionOrigin(origin)','isExtensionOrigin(origin)',TP),
 '10 no comparison':(C,'origin === own ? yield* makeLink','true ? yield* makeLink',TC),
 '11 any first message':(C,'return port === undefined ? refused(failure._tag) : Effect.succeed(true);','return Effect.succeed(true);',TC),
 '11 the limit of a frame':(C,'frames(maxMessageBytes)','frames(maxFrameBytes.toDesktop)',TC),
 '11 waits forever for the first message':(C,'(Option.isNone(first) ? refused("no first message") : Effect.never)','Effect.never',TC),
 '11 a second link of a live generation':(C,'if (shared.isLive(generation)) return false;\n','',TC),
 '12 no status for another version':(C,'failure.generation === undefined ? Effect.void : say(failure.generation, status("unavailable"))','Effect.void',TC),
 '12 ends at an unknown tag':(C,'return port === undefined ? refused(failure._tag) : Effect.succeed(true);','return refused(failure._tag);',TC),
 '13 three tags left out':(C,'"grantOrigin", "recordStart", "recordFrame", "recordStop"]','"grantOrigin"]',TC),
 '14 starts without a store':(C,'Effect.succeed({ kind: "refused", reason: "unavailable" })','Effect.succeed({ kind: "started" })',TC),
 '14 keeps a recording after its port':(C,', Effect.andThen(sink.portEnded(own.generation))','',TC),
 '15 no bound of links':(C,' || links.size >= maxLinks','',TC),
 '16 ends at once at the stop':(D,'return yield* (yield* Companions).take(continued, routed.value.origin);','{ yield* (yield* Companions).take(continued, routed.value.origin); yield* Deferred.await(stopping); return duplex.destroy(); }',TD),
 '16 no word at the stop':(C,'          yield* Effect.timeoutOption(Effect.forEach([...links]','          if (links.size < 0) yield* Effect.timeoutOption(Effect.forEach([...links]',TC),
 '16 waits for the writer':(C,'{ concurrency: "unbounded", discard: true }), farewellWithin)','{ concurrency: "unbounded", discard: true }), "5 seconds")',TC),
 '16 one link after the other':(C,'yield* Effect.timeoutOption(Effect.forEach([...links], ({ farewell }) => farewell, { concurrency: "unbounded", discard: true }), farewellWithin);','yield* Effect.forEach([...links], ({ farewell }) => Effect.timeoutOption(farewell, farewellWithin), { discard: true });',TC),
 '17 the oldest first':(C,'(held) => [port, ...held]','(held) => [...held, port]',TC),
 '17 an origin stays after its withdrawal':(C,'new Set([...origins].filter((origin) => origin !== message.origin))','origins',TC),
 '17 no word of a change of origins':(C,'          return Effect.as(shared.changed, true);\n        case "request"','          return Effect.succeed(true);\n        case "request"',TC),
 '18 answers in the order of the calls':(C,'const answer = waiting.get(message.id);','const answer = [...waiting.values()][0];',TC),
 '19 handed over before the first frame':(C,'if (index === envelopes.length - 1) message.handedOver = true;','message.handedOver = true;',TC),
 '19 handed over in the line':(C,'handedOver: false, done:','handedOver: true, done:',TC),
 '20 handed over after the write':(C,'          if (index === envelopes.length - 1) message.handedOver = true;\n          yield* Effect.tryPromise(() => duplex.write(frame(envelope)));\n','          yield* Effect.tryPromise(() => duplex.write(frame(envelope)));\n          if (index === envelopes.length - 1) message.handedOver = true;\n',TC),
 '21 stops a begun message':(C,'          yield* Effect.tryPromise(() => duplex.write(frame(envelope)));','          if (message.envelopes.length === 0) break;\n          yield* Effect.tryPromise(() => duplex.write(frame(envelope)));',TC),
 '21 writes a message that was given up':(C,'            written.envelopes = [];\n','',TC),
 '29 the name of the profile':(C,'const servedTags = ["status",','const servedTags = ["default", "status",',TD),
}
