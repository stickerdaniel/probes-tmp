BRIDGE = 'fixtures/chat/bridge.ts'
POST = 'packages/bridge-sdk/post.ts'
OWN = 'apps/engine/test/bridge/own-writes.ts'
CHECK = 'scripts/bridge-conformance.ts'
LOOKUP = 'scripts/bridge-conformance-lookup.ts'
FILES = 'scripts/bridge-conformance-files.ts'
WATCH = 'scripts/bridge-conformance-writes.ts'
TOLD = 'scripts/bridge-conformance-told.ts'
RECONCILE = 'apps/engine/src/bridge/reconcile.ts'


def writes(named):
    return f'; bun test --timeout 60000 ./scripts/bridge-conformance-writes.test.ts -t "{named}"'


def lookups(named):
    return f'; bun test --timeout 60000 ./scripts/bridge-conformance-lookup.test.ts -t "{named}"'


def mixups(named):
    return f'; bun test --timeout 60000 ./scripts/bridge-conformance-mixups.test.ts -t "{named}"'


CASES = '; bun scripts/bridge-conformance.ts --platform LINE'
CONTRACT = '; cd packages/bridge-sdk && bun test --timeout 60000 ./contract.test.ts'
PAUSES = '; cd apps/engine && bun test --timeout 60000 ./test/bridge/reconnect.test.ts'
FOUND = '; cd apps/engine && bun test --timeout 60000 ./src/bridge/reconcile.test.ts'
PACKED = '; bun apps/engine/test/bridge/packed.ts'

GAP = 'if (at === undefined) return { _tag: "SyncGap", source: "live", changeKinds: ["MessageCreated"], thread };'
EDITED = '(accepted) => live({ _tag: "MessageEdited", ...occurred(accepted), '
DELETED = '(accepted) => live({ _tag: "MessageDeleted", ...occurred(accepted), thread, messageId, ...(authorId === null ? {} : { authorId }) })'
IS_POSTED = 'const isPosted = Schema.is(Posted);'
PERSON = 'known.isSame(binding, "person", posted.authorId, author)'


def loose(change):
    return (RECONCILE, IS_POSTED, f'const isPosted = Schema.is(Schema.Struct({{ ...Posted.fields, {change} }})) as (value: unknown) => value is Posted;', FOUND)


F = {
    'the probes leave out what the bridge told of its writes': (CHECK, 'return [...problems, ...own, ', 'return [...problems, ', writes('an own post with files fails if the bridge tells nothing')),
    'the cases leave out what the bridge told of its writes': (CHECK, 'const problems = [...own, ...(sample', 'const problems = [...(sample', writes('fail if they differ in the time')),
    'what the bridge told of a write is not compared': (OWN, '  ...writes.filter(({ outcome }) => outcome !== "Rejected").flatMap((write) => wrongFacts(reader, write, problemsOf)),\n', '', writes('fail if they differ')),
    'the time of a post is not compared': (OWN, ': timeOf(told.timestamp) === at, "time"', ': true, "time"', writes('wrong time')),
    'the author of a post is not compared': (OWN, '...("author" in told || told.authorId !== undefined ? isBy(self, authorOf(told)) : []),', '', writes('wrong author')),
    'no author passes as the own person': (OWN, 'unless(told !== null && isSame(reader, "person", right, told)', 'unless(told === null || isSame(reader, "person", right, told)', writes('which is null')),
    'the state of a post is not compared': (OWN, 'isExpiring === (expires !== undefined) && ', '', writes('wrong state')),
    'the id of a post is not compared': (OWN, '...unless(isSame(reader, "message", message, told.id), "id", told.id, message),', '', writes('wrong id')),
    'the chat of a write is not compared': (OWN, 'unless(told === undefined || isAt(reader, thread, told), "chat", ', 'unless(true, "chat", ', writes('wrong chat')),
    'the author of a change is not compared': (OWN, ', ...(change.authorId === undefined || author === null ? [] : isBy(author, change.authorId))', '', writes('with another author')),
    'two joined ids count as two authors': (OWN, 'isSame(reader, "person", right, told)', 'right === told', writes('two ids of the author')),
    'a gap alone counts as word of a post with a time': (OWN, '(write.operation === "post" ? postsTold(reader, write, event) : changesTold(reader, write, event)).some(isShown)', '(write.operation === "post" ? [...postsTold(reader, write, event), ...(event._tag === "SyncGap" ? [event] : [])] : changesTold(reader, write, event)).length > 0', writes('a gap of its chat alone')),
    'a recording leaves out the author of a link': ('fixtures/chat/recording.ts', 'timestamp: "kind", authorId: "id", contentState: codes(', 'timestamp: "kind", contentState: codes(', '; bun test --timeout 60000 ./fixtures/chat/recording.test.ts -t "what the bridge made of it"'),
    'the message itself is no word of a post': (OWN, '(change._tag === "MessageCreated" && isSame(reader, "message", message, change.message.id) ? [change.message] : [])', '(change._tag === "MessageCreated" && message === undefined ? [change.message] : [])', writes('passes with its link')),
    'any deletion counts for a deleted message': (OWN, '(isSame(reader, "message", message, change.messageId) ? [change] : [])', '[change]', writes('another message in the change')),
    'an edit needs no word': (OWN, 'write.outcome === "Submitted" && isNamed(write)', 'write.outcome === "Submitted" && write.operation !== "edit" && isNamed(write)', writes('accepts the edit')),
    'a deletion needs no word': (OWN, 'write.outcome === "Submitted" && isNamed(write)', 'write.outcome === "Submitted" && write.operation !== "delete" && isNamed(write)', writes('accepts the delete')),
    'a refused write may be told': (OWN, '  ...inventedWrites(reader, writes),\n', '', writes('the service has refused them')),
    'the kind and the chat of an own change are not checked': (OWN, '...problemsOf(change).map((problem) => `${named}: ${problem}`), ', '', writes('unique in its chat alone')),
    'a deletion on the own side is not asked for': (CHECK, '      ...writes.flatMap((action) => (action._tag === "Delete" ? [{ name: "delete-for-self", trial: deletedForSelf({ ...action, scope: "self" }, sample) }] : [])),\n', '', writes('on the own side to itself')),
    'an alias of the own person is not expected': (CHECK, ' || joinsAnOwnId(arrived, bridgeCase, step)) return true;', ') return true;', writes('an alias of the own person')),
    'an awaited alias of the own person is skipped': (CHECK, 'if (isAwaited || ', 'if (', '; bun test --timeout 60000 ./scripts/bridge-conformance.test.ts -t "held against the first step"'),
    'an alias may join any known person': (CHECK, ' && !JSON.stringify(steps).includes(JSON.stringify(other))', '', writes('an alias of the own person')),
    'the message itself may not bring the time later': (CHECK, 'const isTimeOpen = ', 'const isTimeOpen = posted.length < 0 && ', writes('brings the time later')),
    'an awaited link waits although the message itself is here': (CHECK, '          if (isMessageItself(step, first)) return void owed.push(step.event);\n', '', writes('pass with the message in place')),
    'a link after the message itself is not expected': (CHECK, '      if (owed.some((link) => differences(link, withOwnIds(link, arrived.event), "link").length === 0)) return true;\n', '', writes('pass with the message before the link')),
    'an alias of the own message is not expected': (CHECK, 'message: [...named, ', 'message: [', writes('pass with a second id of the message')),
    'the message itself has to have the first id of the author': (OWN, '...(isSameAuthor ? { author: { ...told, id: author["id"] } } : {})', '', writes('a second id of the author in the message')),
    'two ids that nobody joined count as one': (OWN, 'isText(right) && isText(told) && isSame(reader, kind, right, told)', 'isText(right) && isText(told) && kind !== undefined', lookups('another author')),
    'a write without effect counts only if the bridge says so': (OWN, 'outcome !== "Rejected" && isUntaken !== true', 'outcome !== "Rejected"', writes('the service did not take')),
    'a later success on the phone counts for a refused write': (WATCH, '          else if (happening._tag !== "NextLookup") writes = writes.map((write) => ({ until: heard(), ...write }));\n', '', writes('succeeds on the phone')),
    'the message itself may have the time of the device': (OWN, '&& !isOfTheClock(told.timestamp)', '&& (isOfTheClock(told.timestamp) || true)', writes('the clock of the device')),
    'a link without a time of the service passes': (OWN, 'event._tag !== "PostLinked" && ', '', writes('with a link if the service names no time')),
    'a file whose message has no time is not asked for': (FILES, '  { name: "upload-without-a-time", needs: "post", files: 1, probe: staysWithoutATime },\n', '', writes('if the service names no time')),
    'a deleted message is always the own one': (WATCH, '...(authorId === undefined ? {} : { author: authorId }), ', '', writes('a message of somebody else is deleted')),
    'both forms of an edit can be left out': (CHECK, '    { name: "edit", isNamed: capabilities.descriptor.capabilities.includes("edit"), features: ["edit times", "edits without a time"] },\n', '', '; bun test --timeout 60000 ./scripts/bridge-conformance.test.ts -t "if its file names edit"'),
    'a post may go away once seen': (OWN, ' && told.contentState !== "view_once"', '', writes('goes away once seen')),
    'a withheld message is word of a post': (OWN, 'told.contentState !== "withheld"', 'told.contentState !== undefined', writes('is withheld')),
    'an own post may be of somebody else': (OWN, '        ...unless(!("author" in told) || told.author.isSelf !== false, "isSelf", false, true),\n', '', writes('somebody else wrote')),
    'a deletion on the own side may be made up': (CHECK, 'if (mayRefuse && isUnsent) return asked;', 'if (mayRefuse && sent === 0) return asked;', writes('never reaches the service')),
    'an echo beside a refused write is wrong': (OWN, 'operation === write.operation && isSame(reader, "message", message, id)', 'operation === write.operation && message === ""', writes('sends them back later')),
    'an alias of the chat of a write is not expected': (CHECK, 'thread: [self, ...writes.map(({ chat }) => chat)]', 'thread: [self]', writes('pass with a second id of the chat$')),
    'an alias of the own chat is not expected': (CHECK, 'thread: [self, ...writes', 'thread: [...writes', writes('a second id of the own chat')),
    'two chats may be joined': (CHECK, 'thread: [[self, chat, other], ', 'thread: [[self], ', writes('joins its chat with')),
    'two messages may be joined': (CHECK, 'message: [[one, two, three, mine, later].map(({ id }) => id)]', 'message: [[one.id]]', writes('(joins its message|same second id)')),
    'two people may be joined': (CHECK, 'person: [[self, chat, other], [self, person, other]]', 'person: [[self, chat, person]]', writes('joins two other people')),
    'the own person may be joined with another one': (CHECK, 'person: [[self, chat, other], [self, person, other]]', 'person: [[person, other]]', writes('joins the own person')),
    'the probes leave out what no write did': (CHECK, '...own, ...watched.extras(), ', '...own, ', writes('(a message that no write names|the service does not have)')),
    'the clock counts only in parts of a second': (OWN, 'Math.floor(began / 1000) * 1000', 'began', writes('in whole seconds')),
    'an own change has to have the first ids': (CHECK, 'if (writes === 0 || !("change" in step)', 'if (writes >= 0 || !("change" in step)', writes('pass with a second id of the chat or of the message')),
    'a second post names its message before the first one': (FILES, 'yield* isMine;\n    const sent', 'yield* stage.play({ _tag: "NextWrite", ends: "accepted", ...sample.later });\n    const sent', writes('passes during another one')),
    'an alias before the connection stands counts as its first word': ('apps/engine/test/bridge/harness.ts', '!isAway(seen) && !isAlias(seen)', '!isAway(seen)', '; bun test --timeout 60000 ./scripts/bridge-conformance-connect.test.ts -t "joins two ids of the account"'),
    'a lookup of an expiring post is not asked for': (LOOKUP, '  { name: "lookup-of-an-expiring-post", needs: "findPost", probe: findsExpiring },\n', '', lookups('the end of a post that expires')),
    'the bridge takes the clock of the device for a link': (BRIDGE, GAP, 'if (at === undefined) return { _tag: "PostLinked", request, posted: postedOf(id, thread, DateTime.nowUnsafe(), accepted) };', CASES),
    'the bridge says nothing of a post without a time': (BRIDGE, GAP, 'if (at === undefined) return undefined;', CASES),
    'the bridge takes the clock of the device in a lookup': [(BRIDGE, 'chat: Schema.String, at: Schema.DateTimeUtcFromString, ...vanishing', 'chat: Schema.String, at: Schema.optionalKey(Schema.DateTimeUtcFromString), ...vanishing', lookups('the clock of the device')), (BRIDGE, 'held.at, held)', 'held.at ?? DateTime.nowUnsafe(), held)')],
    'a lookup without a time may answer a post': (LOOKUP, '"a post without a time", (answer) => "refused" in answer,', '"a post without a time", () => true,', lookups('the clock of the device')),
    'a lookup is compared without its author': (LOOKUP, 'isDeepStrictEqual(withWantedIds(engine, wanted, answer.json), wanted)', 'isDeepStrictEqual({ ...Object(answer.json), authorId: null }, { ...Object(wanted), authorId: null })', lookups('another author')),
    'the bridge says nothing of an own edit': (BRIDGE, EDITED, '(accepted) => undefined && live({ _tag: "MessageEdited", ...occurred(accepted), ', CASES),
    'the bridge takes the clock of the device for an edit': (BRIDGE, EDITED, '(accepted) => live({ _tag: "MessageEdited", ...occurred(accepted), timestamp: DateTime.nowUnsafe(), ', CASES),
    'the bridge says nothing of an own deletion': (BRIDGE, DELETED, '() => undefined', CASES),
    'the journey misses an own deletion': (BRIDGE, DELETED, '() => undefined', PACKED),
    'the bridge links an expiring post as a normal one': (BRIDGE, 'contentState: hides === "timer" ? "expiring" : "normal"', 'contentState: "normal"', CASES),
    'a link needs no author': (POST, 'authorId: Schema.NullOr(PersonId),\n  contentState', 'authorId: Schema.optionalKey(Schema.NullOr(PersonId)),\n  contentState', CONTRACT),
    'a link needs no state': (POST, 'contentState: Schema.Literals(["normal", "expiring"])', 'contentState: Schema.optionalKey(Schema.Literals(["normal", "expiring"]))', CONTRACT),
    'the bridge keeps one pause': (BRIDGE, 'pause = Duration.min(Duration.times(pause, 2), longestPause);', '', PAUSES),
    'the bridge keeps its long pause after a welcome': (BRIDGE, '          pause = firstPause;\n', '', PAUSES),
    'an emptied chat with its starred messages needs no occurrence': (CHECK, 'kind === "ThreadCleared" && change["keepsStarred"] === true', 'kind === "ThreadDeleted" && change["keepsStarred"] === true', '; bun test --timeout 60000 ./scripts/bridge-conformance-writes.test.ts -t "a chat emptied"'),
    'a found post of another account passes': (RECONCILE, ' && answer.success.thread.account === account', '', FOUND),
    'a found post with an empty id passes': loose('id: Schema.String'),
    'a found post without an id passes': loose('id: Schema.optionalKey(Schema.String)'),
    'a found post without a chat passes': loose('thread: Schema.optionalKey(Posted.fields.thread)'),
    'a found post whose time is text passes': loose('timestamp: Schema.Any'),
    'the cases leave out the aliases': (CHECK, '...(sample === undefined ? [] : joinedStrangers(engine, sample)), ', '', mixups('in the case own-')),
    'an event may come before its cause': (TOLD, 'writes: writes.filter(hasBegun)', 'writes', mixups('upload-again-after-its-answer')),
    'a link of an unknown post passes': (TOLD, '[`PostLinked of ${event.request}`]', '[]', mixups('a link of an unknown write')),
    'a new message of somebody else passes': (TOLD, '({ message }, causes) => isWritten(', '({ message }, causes) => ("author" in message && message.author.isSelf === false) || isWritten(', mixups('by somebody else, in its chat')),
    'the same request again is a new post': (WATCH, 'writes = [...writes, before === undefined ? ', 'writes = [...writes, before === undefined || id !== "" ? ', mixups('upload-with-the-status-502')),
    'a bridge that sends one post after another has no second chance': (FILES, 'if (Option.isNone(yield* withinTurns(Deferred.await(going), longest))) yield* isMine;', 'yield* withinTurns(Deferred.await(going), longest);', mixups('passes each bridge')),
    'a post after a refused session names no message': ('scripts/bridge-conformance-calls.ts', 'stage.play({ _tag: "NextWrite", ends: "accepted", ...(id === "write-1" ? sample.mine : sample.later) })', 'Effect.asVoid(Effect.succeed([stage, sample, id]))', CASES),
    'a chat of another account passes': (OWN, 'told.account === account && ', '', mixups('under another account')),
    'an emptied chat needs no cause': (TOLD, 'playedAs(causes, "ChatEmptied").some(({ chat }) => isAt(causes.engine, chat, thread))', 'thread !== undefined && causes !== undefined', mixups('tells ThreadCleared')),
    'a deleted chat needs no cause': (TOLD, 'playedAs(causes, "ChatGone").some(({ chat }) => isAt(causes.engine, chat, thread))', 'thread !== undefined && causes !== undefined', mixups('tells ThreadDeleted')),
    'a state needs no cause': (TOLD, 'isStateOfAPost(causes, event.update) ? []', 'event.update !== undefined ? []', mixups('is delivered')),
    'a reaction needs no cause': (TOLD, '  ReactionAdded: (change, causes) => isReacted(causes, change)', '  ReactionAdded: () => true', mixups('tells a reaction')),
    'the message of somebody else may be told as an own one': (TOLD, 'return !("author" in message) || (isBy(causes, from, message.author.id) && (mine === undefined || message.author.isSelf === null || message.author.isSelf === mine));', 'return [from, mine].length > 0;', mixups('as an own one')),
    'a case lets somebody else be the own person': (CHECK, 'told.length === 0 ? isRightPerson :', 'told.length === 0 ? isRightPerson || true :', mixups('names somebody else')),
    'a case takes no state of an accepted post': (CHECK, 'if (isAcceptedPost(arrived.event) && ', 'if (!isAcceptedPost(arrived.event) && false && ', mixups('passes each bridge')),
    'a found post under a second id of its chat is wrong': (OWN, '...(isSameChat ? { thread: { ...toldChat, id: chat["id"] } } : {}), ', '', mixups('passes each bridge')),
    'the check ends with the last answer': (CHECK, '.pipe(Effect.tap(() => turnsOf(resendWatch)))', '', mixups('lookup-after-a-lost-answer')),
    'an accepted state may come before its post': (CHECK, 'action._tag === "Post" && !isToldEarly && ', 'action._tag === "Post" && ', mixups('the write alone is accepted')),
    'a refused post has no state': (TOLD, '(state === "refused" && request !== undefined && !isTaken(write))', 'false', mixups('the write alone is refused')),
    'a post without a name may be any message': (TOLD, 'some((known) => isSame(causes.engine, "message", known, id))', 'some((known) => known === "" && isSame(causes.engine, "message", known, id))', mixups('tells the second under')),
    'a post without a name may be in any chat': (TOLD, 'write.request === request) && isAt(causes.engine, write.thread, thread))', 'write.request === request) && isAt(causes.engine, thread.id, thread))', mixups('tells the second under')),
    'a post without a name may have any author': (TOLD, '  isBy(causes, causes.self, author) &&\n', '', mixups('tells the second under')),
    'a post after the end is named': ('scripts/bridge-conformance-calls.ts', 'ask: (asked, id) => asked.engine.post({ ...written(asked, id), content: { text } }) }', 'ask: (asked, id) => Effect.andThen(named(asked, id), asked.engine.post({ ...written(asked, id), content: { text } })) }', '; bun test --timeout 60000 ./scripts/bridge-conformance-end.test.ts -t "nobody is connected to"'),
    'the chats of two people may be joined': (CHECK, ', [self, person, other], ...(isGroup', ', ...(isGroup', mixups('joins the chats of two people')),
    'a group may be joined with the chat of a person': (CHECK, '...(isGroup === true ? [[chat, person]] : [])', '...(isGroup === true ? [[chat]] : [])', mixups('joins the group')),
}
