BRIDGE = 'fixtures/chat/bridge.ts'
POST = 'packages/bridge-sdk/post.ts'
OWN = 'apps/engine/test/bridge/own-writes.ts'
CHECK = 'scripts/bridge-conformance.ts'
LOOKUP = 'scripts/bridge-conformance-lookup.ts'
FILES = 'scripts/bridge-conformance-files.ts'
WATCH = 'scripts/bridge-conformance-writes.ts'
TOLD = 'scripts/bridge-conformance-told.ts'
POSTS = 'scripts/bridge-conformance-posts.ts'
RECONCILE = 'apps/engine/src/bridge/reconcile.ts'


def writes(named):
    return f'; bun test --timeout 60000 ./scripts/bridge-conformance-writes.test.ts -t "{named}"'


def lookups(named):
    return f'; bun test --timeout 60000 ./scripts/bridge-conformance-lookup.test.ts -t "{named}"'


def mixups(named):
    return f'; bun test --timeout 60000 ./scripts/bridge-conformance-mixups.test.ts -t "{named}"'



def keys():
    return '; bun test --timeout 60000 ./scripts/bridge-conformance.test.ts -t "stands in no id"'


def freedoms():
    return '; bun test --timeout 120000 ./scripts/bridge-conformance-freedoms.test.ts'


def told(named='finds each wrong bridge'):
    return f'; bun test --timeout 120000 ./scripts/bridge-conformance-mixups.test.ts -t "{named}"'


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
    'what the bridge told of a write is not compared': (OWN, 'return right.map((write) => wrongFacts(reader, write, told, judging))', 'return right.map((): ReadonlyArray<string> => [])', writes('fail if they differ')),
    'the time of a post is not compared': (OWN, 'if (at !== undefined) return DateTime.formatIso(held) === at;', 'if (at !== undefined) return true;', writes('wrong time')),
    'the author of a post is not compared': (OWN, '    [`${at}.authorId`]: person(self),', '    [`${at}.authorId`]: whatever("author"),', writes('wrong author')),
    'no author passes as the own person': (OWN, 'isRight: (told) => typeof told === "string" && isSame(reader, kind, right, told) });', 'isRight: (told) => told === null || (typeof told === "string" && isSame(reader, kind, right, told)) });', writes('which is null')),
    'the state of a post is not compared': (OWN, 'exactly("state", state)', 'whatever("state")', writes('wrong state')),
    'the id of a post is not compared': (OWN, ': isOne("message", "id", message),\n    [`${at}.thread`]', ': whatever("id"),\n    [`${at}.thread`]', writes('wrong id')),
    'the chat of a write is not compared': (OWN, 'isRight: (told) => isAt(reader, thread, told as ThreadAddress) };', 'isRight: (told) => told !== undefined };', writes('wrong chat')),
    'the author of a change is not compared': (OWN, '    [`${kind}.authorId`]: person(author),', '    [`${kind}.authorId`]: whatever("author"),', writes('with another author')),
    'two joined ids count as two authors': (OWN, 'typeof told === "string" && isSame(reader, kind, right, told) });', 'told === right });', writes('two ids of the author')),
    'a gap alone counts as word of a post with a time': (OWN, 'write.operation === "post" && write.at === undefined && isGapOf', 'write.operation === "post" && isGapOf', writes('a gap of its chat alone')),
    'a recording leaves out the author of a link': ('fixtures/chat/recording.ts', 'timestamp: "kind", authorId: "id", contentState: codes(', 'timestamp: "kind", contentState: codes(', '; bun test --timeout 60000 ./fixtures/chat/recording.test.ts -t "what the bridge made of it"'),
    'the message itself is no word of a post': (OWN, 'told.event._tag !== "PostUpdated" && isShown(told)', 'told.event._tag !== "PostUpdated" && told.change?._tag !== "MessageCreated" && isShown(told)', writes('passes with its link')),
    'any deletion counts for a deleted message': (OWN, 'return operation === "delete" && isSame(reader, "message", message, change.messageId);', 'return operation === "delete";', writes('another message in the change')),
    'an edit needs no word': (OWN, 'write.outcome === "Submitted" && write.message !== undefined && ', 'write.outcome === "Submitted" && write.operation !== "edit" && write.message !== undefined && ', writes('accepts the edit')),
    'a deletion needs no word': (OWN, 'write.outcome === "Submitted" && write.message !== undefined && ', 'write.outcome === "Submitted" && write.operation !== "delete" && write.message !== undefined && ', writes('accepts the delete')),
    'a refused write may be told': (OWN, '  if (right.length === 0) return [`', '  if (right.length === 0) return [].length === 0 ? [] : [`', writes('the service has refused them')),
    'the kind and the chat of an own change are not checked': (OWN, '[] : (judging.problemsOf?.(change) ?? [])), ', '[] : []), ', writes('unique in its chat alone')),
    'a deletion on the own side is not asked for': (CHECK, '      ...writes.flatMap((action) => (action._tag === "Delete" ? [{ name: "delete-for-self", trial: deletedForSelf({ ...action, scope: "self" }, sample) }] : [])),\n', '', writes('on the own side to itself')),
    'an alias of the own person is not expected': (CHECK, ' || joinsAnOwnId(arrived, bridgeCase, step)) return true;', ') return true;', writes('an alias of the own person')),
    'an awaited alias of the own person is skipped': (CHECK, 'if (isAwaited || ', 'if (', '; bun test --timeout 60000 ./scripts/bridge-conformance.test.ts -t "held against the first step"'),
    'the message itself may not bring the time later': (CHECK, 'const isTimeOpen = ', 'const isTimeOpen = posted.length < 0 && ', writes('brings the time later')),
    'an awaited link waits although the message itself is here': (CHECK, '          if (isMessageItself(step, first)) return void owed.push(step.event);\n', '', writes('pass with the message in place')),
    'a link after the message itself is not expected': (CHECK, '      if (owed.some((link) => differences(link, withOwnIds(link, arrived.event), "link").length === 0)) return true;\n', '', writes('pass with the message before the link')),
    'an alias of the own message is not expected': (CHECK, 'message: [...named, ', 'message: [', writes('pass with a second id of the message')),
    'the message itself has to have the first id of the author': (OWN, '...(isSameAuthor ? { author: { ...told, id: author["id"] } } : {})', '', writes('a second id of the author in the message')),
    'two ids that nobody joined count as one': (OWN, 'isText(right) && isText(told) && isSame(reader, kind, right, told)', 'isText(right) && isText(told) && kind !== undefined', lookups('another author')),
    'a write without effect counts only if the bridge says so': (OWN, 'outcome !== "Rejected" && isUntaken !== true', 'outcome !== "Rejected"', writes('the service did not take')),
    'a later success on the phone counts for a refused write': (OWN, '(!isOwnMessage && judging.isOfTheService?.(told) === true)', 'false', writes('succeeds on the phone')),
    'the message itself may have the time of the device': (OWN, 'return isNamedByItsLink || (event._tag !== "PostLinked" && !isOfTheClock(held));', 'return isNamedByItsLink || event._tag !== "PostLinked";', writes('the clock of the device')),
    'a link without a time of the service passes': (OWN, 'return isNamedByItsLink || (event._tag !== "PostLinked" && !isOfTheClock(held));', 'return isNamedByItsLink || event._tag === "PostLinked" || !isOfTheClock(held);', writes('with a link if the service names no time')),
    'a file whose message has no time is not asked for': (FILES, '  { name: "upload-without-a-time", needs: "post", files: 1, probe: staysWithoutATime },\n', '', writes('if the service names no time')),
    'a deleted message is always the own one': (WATCH, 'const author = authorId === undefined ? {} : { author: authorId };', 'const author = {};', writes('a message of somebody else is deleted')),
    'both forms of an edit can be left out': (CHECK, '    { name: "edit", isNamed: capabilities.descriptor.capabilities.includes("edit"), features: ["edit times", "edits without a time"] },\n', '', '; bun test --timeout 60000 ./scripts/bridge-conformance.test.ts -t "if its file names edit"'),
    'a withheld message is word of a post': (OWN, 'change.message.contentState !== "withheld"', 'change.message.contentState !== undefined', writes('is withheld')),
    'an own post may be of somebody else': (OWN, 'exactly("isSelf", true)', 'whatever("isSelf")', writes('somebody else wrote')),
    'a deletion on the own side may be made up': (CHECK, 'if (mayRefuse && isUnsent) return [];', 'if (mayRefuse && sent === 0) return [];', writes('never reaches the service')),
    'an alias of the chat of a write is not expected': (CHECK, 'thread: [self, ...writes.map(({ chat }) => chat)]', 'thread: [self]', writes('pass with a second id of the chat$')),
    'an alias of the own chat is not expected': (CHECK, 'thread: [self, ...writes', 'thread: [...writes', writes('a second id of the own chat')),
    'two chats may be joined': (CHECK, 'thread: [[self, chat, other], ', 'thread: [[self], ', writes('joins its chat with')),
    'two messages may be joined': (CHECK, 'message: [[one, two, three, mine, later].map(({ id }) => id)]', 'message: [[one.id]]', writes('(joins its message|same second id)')),
    'two people may be joined': (CHECK, 'person: [[self, chat, other], [self, person, other]]', 'person: [[self, chat, person]]', writes('joins two other people')),
    'the own person may be joined with another one': (CHECK, 'person: [[self, chat, other], [self, person, other]]', 'person: [[person, other]]', writes('joins the own person')),
    'the probes leave out what no write did': (CHECK, '...own, ...watched.extras(), ', '...own, ', writes('(a message that no write names|the service does not have)')),
    'the clock counts only in parts of a second': (OWN, 'shown >= began - aSecond', 'shown >= began', writes('in whole seconds')),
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
    'an event may come before its cause': (TOLD, 'played.filter(({ after }) => after <= told.place)', 'played', mixups('tells the state signed_out')),
    'a link of an unknown post passes': (TOLD, 'if (event._tag === "PostLinked") return false;', 'if (event._tag === "PostLinked") return true;', mixups('a link of an unknown write')),
    'a new message of somebody else passes': (TOLD, '  MessageCreated: ({ message }, causes) => isSent(causes, message),', '  MessageCreated: ({ message }, causes) => ("author" in message && message.author.isSelf === false) || isSent(causes, message),', mixups('by somebody else, in its chat')),
    'the same request again is a new post': (WATCH, 'writes = [...writes, before === undefined ? ', 'writes = [...writes, before === undefined || id !== "" ? ', writes('once the same post comes again')),
    'a bridge that sends one post after another has no second chance': (FILES, 'if (Option.isNone(yield* withinTurns(Deferred.await(going), longest))) yield* isMine;', 'yield* withinTurns(Deferred.await(going), longest);', freedoms()),
    'a post after a refused session names no message': ('scripts/bridge-conformance-calls.ts', 'stage.play({ _tag: "NextWrite", ends: "accepted", ...(id === "write-1" ? sample.mine : sample.later) })', 'Effect.asVoid(Effect.succeed([stage, sample, id]))', mixups('the wrong value 2')),
    'a chat of another account passes': (OWN, 'told.account === account && ', '', mixups('under another account')),
    'an emptied chat needs no cause': (TOLD, 'playedAs(causes, "ChatEmptied").some(({ chat }) => isAt(causes.engine, chat, thread))', 'thread !== undefined && causes !== undefined', mixups('tells ThreadCleared')),
    'a deleted chat needs no cause': (TOLD, 'playedAs(causes, "ChatGone").some(({ chat }) => isAt(causes.engine, chat, thread))', 'thread !== undefined && causes !== undefined', mixups('tells ThreadDeleted')),
    'a state needs no cause': (TOLD, 'if (event._tag === "PostUpdated") return isReceipt(causes, event.update);', 'if (event._tag === "PostUpdated") return true;', mixups('is delivered')),
    'a reaction needs no cause': (TOLD, '  ReactionAdded: (change, causes) => isReacted(causes, change)', '  ReactionAdded: () => true', mixups('tells a reaction')),
    'the message of somebody else may be told as an own one': (TOLD, 'return (from === undefined || isSame(causes.engine, "person", from, message.author.id ?? undefined)) && (mine === undefined || message.author.isSelf === mine);', 'return [from, mine].length > 0;', mixups('as an own one')),
    'a case lets somebody else be the own person': (CHECK, 'told.length === 0 ? isRightPerson :', 'told.length === 0 ? isRightPerson || true :', mixups('names somebody else')),
    'a case takes no state of an accepted post': (CHECK, 'if (isAcceptedPost(arrived.event) && ', 'if (!isAcceptedPost(arrived.event) && false && ', freedoms()),
    'a found post under a second id of its chat is wrong': (OWN, '...(isSameChat ? { thread: { ...toldChat, id: chat["id"] } } : {}), ', '', freedoms()),
    'the check ends with the last answer': (CHECK, '    yield* watched.rested;\n', '', told('(lookup-after-a-lost-answer|finds)')),
    'an accepted state may come before its post': (CHECK, 'action._tag === "Post" && !isToldEarly && ', 'action._tag === "Post" && ', mixups('the write alone is accepted')),
    'a refused post has no state': (OWN, 'const right = told.event._tag === "PostUpdated" ? about : about.filter(isTaken);', 'const right = about.filter(isTaken);', mixups('the write alone is refused')),
    'a post without a name may be any message': (OWN, 'typeof told === "string" && !isStrange(reader, told, judging) }', 'typeof told === "string" }', mixups('tells the second under')),
    'a post after the end is named': ('scripts/bridge-conformance-calls.ts', 'ask: (asked, id) => asked.engine.post({ ...written(asked, id), content: { text } }) }', 'ask: (asked, id) => Effect.andThen(named(asked, id), asked.engine.post({ ...written(asked, id), content: { text } })) }', '; bun test --timeout 60000 ./scripts/bridge-conformance-end.test.ts -t "nobody is connected to"'),
    'the chats of two people may be joined': (CHECK, ', [self, person, other], ...(isGroup', ', ...(isGroup', mixups('joins the chats of two people')),
    'a group may be joined with the chat of a person': (CHECK, '...(isGroup === true ? [[chat, person]] : [])', '...(isGroup === true ? [[chat]] : [])', mixups('joins the group')),
    'an occurrence may belong to two events': (OWN, 'return !isOfTheMessage && change', 'return change !== undefined || change', told()),
    'the id of the message passes as an occurrence': (OWN, 'return !isOfTheMessage && change', 'return change', told()),
    'the text of an own write is not compared': (OWN, '"MessageEdited.content.text": text === undefined ? whatever("text") : exactly("text", text)', '"MessageEdited.content.text": whatever("text")', told()),
    'the text of an own message is not compared': (OWN, '"MessageCreated.message.text": text === undefined ? whatever("text") : exactly("text", text)', '"MessageCreated.message.text": whatever("text")', told()),
    'the mentions of an own edit are not compared': (OWN, '"MessageEdited.content.mentions": marks', '"MessageEdited.content.mentions": whatever("mentions")', told()),
    'the mentions of an own message are not compared': (OWN, '"MessageCreated.message.mentions": marks', '"MessageCreated.message.mentions": whatever("mentions")', told()),
    'a mention has to have the first id of the person': (OWN, '(toldId === id || (kind === "user" && isSame(reader, "person", id, toldId)))', 'toldId === id', freedoms()),
    'an own message may answer another one': (OWN, '"MessageCreated.message.replyTo": nothing("reply")', '"MessageCreated.message.replyTo": whatever("reply")', told()),
    'the files of an own message are not compared': (OWN, 'return sent === undefined || (held.length === sent.length', 'return sent !== undefined || held.length > 0 || (held.length === held.length', told()),
    'a batch of a write may name a history request': (OWN, 'isOfTheService ? whatever("history request") : nothing("history request")', 'whatever("history request")', told()),
    'a normal post may have an end': (OWN, 'expires?.until === undefined ? nothing("end")', 'expires?.until === undefined ? whatever("end")', mixups('PostLinked.posted.expiresAt')),
    'the end of a post is not compared': (OWN, 'DateTime.isDateTime(told) && DateTime.formatIso(told) === expires.until }', 'DateTime.isDateTime(told) }', writes('names the end that the service gives')),
    'an accepted state may hold for all before it': (OWN, '"PostUpdated.update.upTo": nothing("upTo")', '"PostUpdated.update.upTo": whatever("upTo")', told()),
    'a taken post may be told as refused': (OWN, 'isTaken(write) ? exactly("state", "accepted") :', 'isTaken(write) ? whatever("state") :', told()),
    'an accepted state may name any person': (OWN, 'isRight: (told) => typeof told === "string" && (judging.recipients ?? []).some((one) => isSame(reader, "person", one, told)) }', 'isRight: (told) => typeof told === "string" }', told()),
    'the time of an own change is not compared': (OWN, '    [`${kind}.timestamp`]: time,', '    [`${kind}.timestamp`]: whatever("time"),', told()),
    'the time of a told message is not compared': (OWN, '      "MessageCreated.timestamp": time,', '      "MessageCreated.timestamp": whatever("time"),', told()),
    'a gap of another chat counts': (OWN, ' && event.thread !== undefined && isAt(reader, thread, event.thread);', ';', told()),
    'a gap of a repair counts': (OWN, 'event._tag === "SyncGap" && event.source === "live" && ', 'event._tag === "SyncGap" && ', told()),
    'a gap of other changes counts': (OWN, ' && event.changeKinds.includes("MessageCreated") &&', ' &&', told()),
    'a write that the session refused counts as taken': (WATCH, ' || (wasRefusing && outcome !== "Submitted")', '', writes('that the ended session refused')),
    'the id of another write in an answer passes': (WATCH, 'answer.json.request !== id)', 'answer.json.request !== id && false)', '; bun test --timeout 60000 ./scripts/bridge-conformance.test.ts -t "answers with the id of another write"'),
    'the end of the session needs no cause': (TOLD, 'return event._tag !== "Health" || !sessionStates', 'return event._tag === "Health" || !sessionStates', told()),
    'the end of the session by a token has no cause': (TOLD, ' || (state === "signed_out" && playedAs(causes, "TokenEnds").length > 0)', '', CASES),
    'an event that breaks its schema passes in a probe': (CHECK, '...engine.broken(), ', '', told()),
    'an alias in two steps is not expected': (CHECK, 'named.length < 2 && named.every', 'named.length === 1 && named.every', freedoms()),
    'an alias may join any known person': (CHECK, 'named.length < 2 && named.every((id) => own.includes(id))', 'named.some((id) => own.includes(id))', writes('an alias of the own person')),
    'two posts at once are not asked for': ('scripts/bridge-conformance-posts.ts', '  { name: "two-posts-at-once", needs: "post", probe: postsAtOnce },\n', '', mixups('two-posts-at-once')),
    'two edits at once are not asked for': ('scripts/bridge-conformance-posts.ts', '  { name: "two-edits-at-once", needs: "edit", probe: editsAtOnce },\n', '', mixups('probe two-edits-at-once')),
    'the first of two posts has no name': ('scripts/bridge-conformance-posts.ts', '    for (const [id, own] of texts) if (own !== last) stage.nameWrite(id, sample.mine);\n', '', mixups('PostLinked.posted.timestamp')),
    'the bridge drops the mentions of an edit': (BRIDGE, 'content: { text, mentions } })),', 'content: { text, mentions: [] } })),', CASES),
    'a field loses its wrong value': ('scripts/bridge-conformance-fields.ts', '  "PostUpdated.update.upTo": { wrong: () => [true] },', '  "PostUpdated.update.upTo": { wrong: () => [] },', '; bun test --timeout 60000 ./scripts/bridge-conformance-fields.test.ts'),
    'the contract loses a line that leaves a field free': ('docs/bridge-contract.md', 'Without `authorId` the change applies to whoever wrote the message.', 'The author is optional.', '; bun test --timeout 60000 ./scripts/bridge-conformance-fields.test.ts'),
    'the run hides what it does not judge': (CHECK, '[...unjudgedLines(), ...lines]', '[...lines]', '; bun test --timeout 60000 ./scripts/bridge-conformance.test.ts -t "exits with 0 if every case passes"'),
    'the mirror keeps one event for each occurrence of the message': ('packages/mirror/changelog.ts', 'WHERE source = ${source} AND occurrence = ${occurrence}`).length > 0) return "known"', 'WHERE source = ${source} AND (occurrence = ${occurrence} OR id = ${id})`).length > 0) return "known"', '; bun test --timeout 60000 ./packages/mirror/changelog.test.ts -t "occurrence of its own"'),
    'an own event may have the source history': (OWN, 'held !== "history" || isOfTheService', 'held !== undefined', mixups('Batch.source')),
    'the time of an update may be that of the device': (OWN, 'isRight: (held) => DateTime.isDateTime(held) && !isOfTheClock(held) }', 'isRight: (held) => DateTime.isDateTime(held) }', told()),
    'a clock in another zone passes': (OWN, 'Math.abs(away) <= mostAway ? away : 0', '0', told()),
    'an edit may have a time that the service did not give': (OWN, 'return isUntimed || (isOfTheService', 'return !isUntimed || (isOfTheService', told()),
    'a service that stamps its edits has no way through': (OWN, 'return isUntimed || (isOfTheService', 'return (isOfTheService', writes('with the clock of a service that stamps them')),
    'two files may have one id': (OWN, 'if (new Set(held.map(({ id }) => id)).size < held.length) return false;', '', told()),
    'another type of a file passes': (OWN, '|| agrees(contentType, sent[index]?.contentType)', '|| agrees(contentType, contentType)', told()),
    'a file may show its locator': (WATCH, ', ...shownLocators(engine)]', ']', told()),
    'two chats may have one occurrence': (WATCH, ', ...sharedOccurrences(engine)', '', told()),
    'the same event under a second id counts as another one': (OWN, '|| isOneEvent(reader, other.change, change));', '|| isDeepStrictEqual(other.change, change));', freedoms()),
    'a post after the status 502 may be told as refused': (OWN, 'write.outcome === "Rejected" ? exactly("state", "refused") : nothing("state")', 'exactly("state", "refused")', mixups('the write alone is refused')),
    'the end of the session passes during a good renewal': ('scripts/bridge-conformance-session.ts', '...(isAnswered ? yield* wrongEnds(asked, when) :', '...(isAnswered ? [] :', '; bun test --timeout 60000 ./scripts/bridge-conformance-session.test.ts -t "during a renewal that gives a new token"'),
    'the message of somebody else may be told without its content': (TOLD, 'if ((message.contentState === "normal") !== (hides === undefined)) return false;', '', mixups('without its content')),
    'the message of somebody else may be told without its author': (TOLD, 'isSame(causes.engine, "person", from, message.author.id ?? undefined)', '(message.author.id === null || isSame(causes.engine, "person", from, message.author.id))', told()),
    'the message of somebody else may be told without its direction': (TOLD, 'message.author.isSelf === mine);', 'message.author.isSelf === null || message.author.isSelf === mine);', told()),
    'the cases know no person of the chat': (CHECK, 'bridgeCase.self, resendWatch, ownChangeProblems(bridge.capabilities), features, sample)', 'bridgeCase.self, resendWatch, ownChangeProblems(bridge.capabilities), features)', freedoms()),
    'the cases refuse the gap under a second id of the chat': (CHECK, 'event["_tag"] === "SyncGap" && writes > 0', 'event["_tag"] === "SyncGap" && writes < 0', freedoms()),
    'the message itself does not name an unnamed post': (OWN, '[...linked, ...shown]', '[...linked]', freedoms()),
    'the cases refuse the same event twice': (CHECK, '      if (isToldAgain(arrived, step)) return true;\n', '', freedoms()),
    'the cases refuse an own change as a repair': (CHECK, '(step.source === "live" ? asLive(arrived) : arrived)', 'arrived', freedoms()),
    'the cases refuse an own message as a repair': (CHECK, '{ ...asLive(arrived), change:', '{ ...arrived, change:', freedoms()),
    'the cases refuse an edit with an empty list of files': (CHECK, 'change: withoutAnEmptyList(change)', 'change', freedoms()),
    'an edit with an empty list of files is refused': (OWN, 'exactly("files", [])', 'nothing("files")', freedoms()),
    'a route for reading alone is asked to write': ('scripts/bridge-conformance-posts.ts', 'offers({ needs: operation }) && ', '', '; bun test --timeout 60000 ./scripts/bridge-conformance.test.ts -t "reading alone"'),
    'events in two chats are not asked for': ('scripts/bridge-conformance-posts.ts', '  { name: "events-in-two-chats", brings: "MessageCreated", probe: inTwoChats },\n', '', writes('own posts in two chats')),
    'a message that reaches another chat passes': (POSTS, '...(reached === right ? [] : [', '...(reached !== undefined ? [] : [', writes('if the second one reaches the first chat')),
    'a second send in the other chat passes': (POSTS, '...wrongCount(asked, own.length, "two chats at once"), ', '', writes('if the second one is sent twice')),
    'a person stands for the second chat': (POSTS, '{ chat: secondChat, from: other, ...two }', '{ chat: other, from: other, ...two }', writes('whose chats are messages')),
    'the second post may not have the time of now': (OWN, 'return isNamedByItsLink || (event._tag', 'return (event._tag === "PostLinked" && isNamedByItsLink) || (event._tag', freedoms()),
    'a key in an id without a locator passes': (TOLD, 'hiddenIn(value).some(({ isKey }) => isKey) || ', '', told()),
    'a key of the locator in an id passes': (TOLD, ' || hiddenIn(hidden).some(isShownIn(value, [...ids, value]))', '', keys()),
    'an id that stands in the locator too counts as a key': (TOLD, 'value.length >= shortestPart && !known.some((id) => id.includes(value))', 'value.length >= shortestPart', keys()),
    'the cases refuse an event that comes again in other words': (CHECK, '["occurrence", "authorId", "timestamp"]', '[""]', freedoms()),
    'the cases refuse an event that comes again with an empty list of files': (CHECK, 'without(held, field), withoutAnEmptyList(change))', 'without(held, field), change)', freedoms()),
    'the cases refuse the accepted state before another one': (CHECK, 'if (isAcceptedPost(arrived.event) && (step === undefined || !isAwaitedBy(step, arrived))) return true;', 'if (isAcceptedPost(arrived.event) && !(step !== undefined && "event" in step && isObject(step.event) && step.event["_tag"] === "PostUpdated")) return true;', writes('passes before the state that a case expects')),
}

F.update({
"the cases want the bare id of an event": ("scripts/bridge-conformance.ts","const arrived = withNamedOccurrence(step, old === undefined ? first : waiting.shift(), names);","const arrived = old === undefined ? first : waiting.shift();",'; bun test --timeout 60000 ./scripts/bridge-conformance.test.ts -t "the occurrence of an event"'),
"the cases take an event id without the id of the service": ("scripts/bridge-conformance.ts"," || !String(occurrence).includes(String(name))) return arrived;",") return arrived;",'; bun test --timeout 60000 ./scripts/bridge-conformance.test.ts -t "the occurrence of an event"'),
"the cases take two ids for one event": ("scripts/bridge-conformance.ts","if (!names.has(occurrence) && ![...names.values()].includes(name)) names","if (!names.has(occurrence)) names",'; bun test --timeout 60000 ./scripts/bridge-conformance.test.ts -t "the occurrence of an event"'),
"the cases take one id for two events": ("scripts/bridge-conformance.ts","if (!names.has(occurrence) && ![...names.values()].includes(name)) names","if (![...names.values()].includes(name)) names",'; bun test --timeout 60000 ./scripts/bridge-conformance.test.ts -t "the occurrence of an event"'),
"the known reactions keep the id of the bridge": ("scripts/bridge-conformance.ts",".map((occurrence) => names.get(occurrence) ?? occurrence).toSorted()","",'; bun test --timeout 60000 ./scripts/bridge-conformance.test.ts -t "the occurrence of an event"'),
})
