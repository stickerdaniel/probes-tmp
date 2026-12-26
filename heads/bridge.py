import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
B = "packages/bridge-sdk/"
R = "scripts/required.ts"
C = "scripts/check-boundaries.ts"
message, contract, media, state, able = (f"./{B}{name}.test.ts" for name in ("message", "contract", "media", "state-format", "capabilities"))
A = B + "address.ts"
P = B + "post.ts"
unit = "validMentions"
gone = lambda path, text: [(path, text, "")]

faults = {
    "a-range-may-cut-an-emoji-at-its-start": ([(B + "message.ts", " && !splitsCharacter(text, start)", "")], message, unit),
    "a-range-may-cut-an-emoji-at-its-end": ([(B + "message.ts", " && !splitsCharacter(text, end)", "")], message, unit),
    "a-range-may-be-empty": ([(B + "message.ts", "start < end &&", "start <= end &&")], message, unit),
    "a-range-may-start-before-the-text": ([(B + "message.ts", "start >= 0 && ", "")], message, unit),
    "a-range-may-end-after-the-text": ([(B + "message.ts", " && end <= text.length", "")], message, unit),
    "the-first-of-two-overlapping-ranges-stays": ([(B + "message.ts", " && mention.end <= (ordered[at + 1]?.start ?? text.length)", "")], message, unit),
    "ranges-that-touch-overlap": ([(B + "message.ts", "if (reached <= mention.start", "if (reached < mention.start")], message, unit),
    "the-second-of-two-overlapping-ranges-stays": ([(B + "message.ts", "reached <= mention.start && ", "")], message, unit),
    "only-the-range-before-counts": ([(B + "message.ts", "Math.max(reached, mention.end)", "mention.end")], message, unit),
    "ranges-count-in-the-order-they-came": ([(B + "message.ts", "whole.toSorted((a, b) => a.start - b.start)", "whole")], message, unit),
    "a-hidden-message-names-no-thread": ([(B + "message.ts", "Schema.Struct({ ...shown, contentState: Schema.Literals([\"view_once\", \"withheld\"]) })", "Schema.Struct({ id: MessageId, timestamp: Schema.DateTimeUtcFromString, contentState: Schema.Literals([\"view_once\", \"withheld\"]) })")], message, "Message"),
    "a-download-stops-after-its-limit": ([(B + "media.ts", "return read > maxBytes", "return read - chunk.byteLength > maxBytes")], media, "download"),
    "a-short-download-counts-as-whole": ([(B + "media.ts", "attachment.size === undefined || attachment.size === read", "true")], media, "download"),
    "two-downloads-share-one-count": ([(B + "media.ts", "  <E, R>(source: Stream.Stream<Uint8Array, E, R>): Stream.Stream<Uint8Array, E | DownloadStopped, R> =>\n    Stream.suspend(() => {\n      let read = 0;", "  <E, R>(source: Stream.Stream<Uint8Array, E, R>): Stream.Stream<Uint8Array, E | DownloadStopped, R> => {\n    let read = 0;\n    return Stream.suspend(() => {"), (B + "media.ts", "      );\n    });\n", "      );\n    });\n  };\n")], media, "download"),
    "a-migration-takes-the-first-edge": ([(B + "state-format.ts", "    paths = paths.flatMap((path) =>", "    paths = paths.slice(0, 1).flatMap((path) =>"), (B + "state-format.ts", "        return [[...path, edge]];\n      }),", "        return [[...path, edge]];\n      }).slice(0, 1),")], state, "migrationPath"),
    "a-read-format-needs-a-migration": ([(B + "state-format.ts", "return reads.includes(found) ? Result.succeed([]) : Result.fail(", "return Result.fail(")], state, "migrationPath"),
    "every-format-opens": ([(B + "state-format.ts", "return reads.includes(found) ? Result.succeed([]) : Result.fail(new UndeclaredFormat({ found, supported: reads }))", "return Result.succeed([])")], state, "migrationPath"),
    "a-bridge-writes-what-it-cannot-read": ([(B + "state-format.ts", "reads.includes(writes)", "reads.length > 0 || reads.includes(writes)")], state, "a bridge reads"),
    "a-bridge-posts-without-limits": ([(B + "capabilities.ts", "!capabilities.includes(\"post\") || limits !== undefined", "capabilities.length >= 0 || limits !== undefined")], able, "without limits"),
    "messaging-needs-no-operation": ([(B + "capabilities.ts", "descriptor.capabilities.includes(hasItsOperation[capability])", "descriptor.capabilities.length >= 0 || hasItsOperation[capability] === undefined")], able, "without post"),
    "messaging-names-any-route": ([(B + "capabilities.ts", "routes.some(({ id }) => id === route)", "routes.length > 0 || route === undefined")], able, "no line declares"),
    "a-fixed-site-asks-for-the-address-of-a-school": ([(B + "capabilities.ts", "site === \"given\" ||", "site !== undefined ||")], able, "address of a school"),
    "an-operation-counts-twice": ([(B + "capabilities.ts", "capabilities: Schema.UniqueArray(ChatOperation), limits", "capabilities: Schema.Array(ChatOperation), limits")], able, "named twice"),
    "a-given-site-needs-no-check": (gone(B + "index.ts", "  if (capabilities.site === \"given\" && source.checkSite === undefined) throw new Error(\"A bridge whose site is given has checkSite.\");\n"), able, "defineBridge"),
    "a-fixed-site-has-a-check": (gone(B + "index.ts", "  if (capabilities.site === \"fixed\" && source.checkSite !== undefined) throw new Error(\"A bridge whose site is fixed has no checkSite.\");\n"), able, "defineBridge"),
    "a-misspelled-field-passes": ([(B + "index.ts", "(Capabilities, { onExcessProperty: \"error\" })", "(Capabilities)")], able, "defineBridge"),
    "a-gap-has-one-end": ([(B + "connect.ts", "Schema.Struct({ from: Position, to: Position })", "Schema.Struct({ from: Position, to: Schema.optionalKey(Position) })")], contract, "refuses"),
    "a-gap-names-no-change": ([(B + "connect.ts", "changeKinds: Schema.NonEmptyArray(AnyChangeKind)", "changeKinds: Schema.Array(AnyChangeKind)")], contract, "refuses"),
    "a-checkpoint-hides-the-one-before": ([(B + "connect.ts", "after: Schema.NullOr(Id), value", "after: Schema.optionalKey(Schema.NullOr(Id)), value")], contract, "refuses"),
    "a-deletion-needs-a-thread": ([(B + "connect.ts", "MessageDeleted: { ...happened, thread: Schema.optionalKey(ThreadAddress)", "MessageDeleted: { ...happened, thread: ThreadAddress")], contract, "comes back"),
    "the-bridge-tells-no-lost-connection": ([(B + "connect.ts", "\"ready\", \"disconnected\", ", "\"ready\", ")], contract, "comes back"),
    "a-step-asks-for-nothing": ([(B + "attempt.ts", "Schema.NonEmptyArray(InputField)", "Schema.Array(InputField)")], contract, "refuses"),
    "a-message-takes-every-range": ([(B + "message.ts", "validMentions(text, mentions).length === mentions.length", "mentions.length >= 0")], message, "Message"),
    "an-edit-takes-every-range": ([(B + "message.ts", "  .check(hasValidMentions)\n  .annotate({ identifier: \"EditedContent\" })", "  .annotate({ identifier: \"EditedContent\" })")], contract, "refuses"),
    "a-longer-download-counts-as-whole": ([(B + "media.ts", "attachment.size === read", "attachment.size <= read")], media, "download"),
    "an-origin-has-a-path": ([(A, "new URL(value).origin === value && ", "")], able, "with a path"),
    "an-origin-has-a-star": ([(A, " && !value.includes(\"*\")", "")], able, "a star inside"),
    "a-family-is-a-whole-top-level-name": ([(A, "[a-z0-9])?)+\\.[a-z](?:", "[a-z0-9])?)*\\.[a-z](?:")], able, "top-level"),
    "a-family-is-under-an-ip-address": ([(A, "?)+\\.[a-z](?:[a-z0-9-]*", "?)+\\.[a-z0-9](?:[a-z0-9-]*")], able, "IP address"),
    "a-name-that-ends-alike-is-in-the-family": ([(A, "family.split(\"//*\")", "family.split(\"//*.\")")], able, "allowsRequest"),
    "a-family-has-every-port": ([(A, "url.port === \"\" && ", "")], able, "allowsRequest"),
    "a-family-has-every-scheme": ([(A, "url.protocol === scheme && ", "")], able, "allowsRequest"),
    "a-site-is-every-path-that-begins-alike": ([(A, "url.pathname.startsWith(`${pathname}/`)", "url.pathname.startsWith(pathname)")], able, "allowsRequest"),
    "a-site-is-its-whole-origin": ([(A, "url.origin === origin && (", "url.origin === origin || (")], able, "allowsRequest"),
    "a-request-has-any-method": ([(B + "capabilities.ts", "declared.method === method && ", "")], able, "allowsRequest"),
    "an-address-has-a-password": ([(A, " && url.username === \"\" && url.password === \"\"", "")], able, "allowsRequest"),
    "an-account-without-a-site-reaches-one": ([(A, "site !== undefined && isInSite(url, site)", "site === undefined || isInSite(url, site)")], able, "allowsRequest"),
    "a-family-needs-no-encryption": ([(A, "/^(?:https|wss):", "/^(?:https?|wss?):")], able, "without encryption"),
    "a-person-in-an-address-passes": ([(A, "url.username === \"\" && ", "")], able, "allowsRequest"),
    "a-password-in-an-address-passes": ([(A, " && url.password === \"\"", "")], able, "allowsRequest"),
    "a-document-counts-as-its-server": ([(A, "[\"http:\", \"https:\", \"ws:\", \"wss:\"].includes(url.protocol)", "url.protocol !== \"\"")], able, "address of a document"),
    "a-path-climbs-out-of-the-site": ([(A, "!climbs(url.pathname) && ", "")], able, "decodes the address"),
    "an-encoded-path-climbs": ([(A, "if (decoded !== path) return rounds === 0 || climbs(decoded, rounds - 1);", "if (rounds < 0) return true;")], able, "decodes the address"),
    "an-encoded-backslash-climbs": ([(A, "path.split(/[/\\\\]/u)", "path.split(\"/\")")], able, "decodes the address"),
    "an-address-encoded-twice-climbs": ([(A, "climbs(decoded, rounds - 1)", "climbs(decoded.replaceAll(\"%\", \"\"), rounds - 1)")], able, "decodes the address"),
    "a-small-letter-alone-climbs": ([(A, "[0-9a-f]/giu", "[0-9a-f]/gu")], able, "decodes the address"),
    "a-path-encoded-without-end-passes": ([(A, "return rounds === 0 || climbs(decoded, rounds - 1)", "return rounds > 0 && climbs(decoded, rounds - 1)")], able, "decodes the address"),
    "every-encoded-path-climbs": ([(A, "return rounds === 0 || climbs(decoded, rounds - 1)", "return true")], able, "decodes the address"),
    "a-parameter-hides-the-climb": ([(A, "[;?#]", "[?#]")], able, "decodes the address"),
    "a-control-character-hides-the-climb": ([(A, "/\\p{Cc}/u.test(path) || ", "")], able, "decodes the address"),
    "a-sign-in-page-needs-no-encryption": ([(B + "capabilities.ts", "Schema.UniqueArray(Schema.Union([Schema.Literal(\"site\"), Origin]))", "Schema.UniqueArray(Schema.String)")], able, "sign-in page without"),
    **{f"{scheme}-is-the-scheme-of-an-app": ([(A, f"\"{scheme}\", ", "")], contract, "refuses") for scheme in ("about", "blob", "data", "file", "ftp")},
    "the-web-without-encryption-is-an-app": ([(A, "\"ftp\", \"http\", ", "\"ftp\", ")], contract, "refuses"),
    "an-open-socket-is-an-app": ([(A, "\"https\", \"ws\", \"wss\"]);", "\"https\", \"wss\"]);")], contract, "refuses"),
    "a-socket-is-an-app": ([(A, "\"https\", \"ws\", \"wss\"]);", "\"https\", \"ws\"]);")], contract, "refuses"),
    "an-emptied-chat-hides-what-it-keeps": ([(B + "connect.ts", ", keepsStarred: Schema.optionalKey(Schema.Literal(true))", "")], contract, "comes back"),
    "a-question-mark-hides-the-climb": ([(A, "[;?#]", "[;#]")], able, "decodes the address"),
    "a-hash-hides-the-climb": ([(A, "[;?#]", "[;?]")], able, "decodes the address"),
    "every-dot-climbs": ([(A, "/^\\.\\.(?:[;?#]|$)/u", "/\\.\\./u")], able, "decodes the address"),
    "a-site-without-a-path-reaches-nothing": ([(A, "pathname === \"/\" || (!climbs", "(!climbs")], able, "without a path"),
    "a-site-has-every-scheme": ([(A, "url.origin === origin && (", "url.host === new URL(site).host && (")], able, "without a path"),
    "a-name-inside-counts-as-the-family": ([(A, "url.hostname.endsWith(name)", "url.hostname.includes(name)")], able, "allowsRequest"),
    "an-origin-needs-no-encryption": ([(A, "isOrigin = (value: string) => [\"https\", \"wss\"]", "isOrigin = (value: string) => [\"http\", \"https\", \"wss\"]")], able, "one host without encryption"),
    "a-page-of-a-fixed-site-passes": ([(B + "capabilities.ts", ", ...signIn.pages]", "]")], able, "page of a school"),
    "a-scheme-of-the-web-is-an-app": ([(B + "capabilities.ts", "Schema.String.check(Schema.makeFilter(isAppScheme, { expected: \"the scheme of an app, such as moodlemobile\" }))", "Schema.String")], able, "scheme of an app"),
    "a-write-names-a-result": ([(B + "capabilities.ts", "effect: Schema.Literal(\"write\"), input: JsonObject }", "effect: Schema.Literal(\"write\"), input: JsonObject, output: Schema.optionalKey(JsonObject) }")], able, "result of a write"),
    "a-step-opens-every-page": ([(B + "attempt.ts", "pages.some((page) => isAtPlace(url, page, site))", "pages.length > 0")], able, "allowsStep"),
    "a-step-opens-every-app": ([(B + "attempt.ts", "schemes.includes(new URL(address).protocol.slice(0, -1))", "schemes.length > 0")], able, "allowsStep"),
    "a-page-returns-to-every-app": ([(B + "attempt.ts", " && schemes.includes(step.scheme)", "")], able, "allowsStep"),
    "a-consent-page-is-not-checked": ([(B + "attempt.ts", "case \"OAuth\":\n      return opens(step.address);", "case \"OAuth\":\n      return true;")], able, "allowsStep"),
    "a-display-opens-everything": ([(B + "attempt.ts", "step.open === undefined || opens(step.open)", "true")], able, "allowsStep"),
    "a-display-needs-a-link": ([(B + "attempt.ts", "step.open === undefined || opens(step.open)", "step.open !== undefined && opens(step.open)")], able, "allowsStep"),
    "a-secret-needs-a-page": ([(B + "attempt.ts", "    case \"Unlock\":\n      return true;", "    case \"Unlock\":\n      return pages.length === 0;")], able, "allowsStep"),
    "a-row-has-no-file": ([(B + "connect.ts", ", attachments: Schema.optionalKey(Schema.Array(Attachment))", "")], contract, "comes back"),
    "a-deletion-needs-an-author": ([(P, "authorId: Schema.NullOr(PersonId)", "authorId: PersonId")], contract, "comes back"),
    "a-download-needs-a-message": ([(B + "media.ts", ", Schema.Struct({ entity: Schema.NonEmptyString, key: Schema.NonEmptyString })]", "]")], contract, "comes back"),
    "a-site-has-no-path": ([(A, "`${origin}${pathname === \"/\" ? \"\" : pathname}`", "origin")], able, "a school has"),
    "a-site-ends-with-a-slash": ([(A, " && !value.endsWith(\"/\")", ""), (A, "${pathname === \"/\" ? \"\" : pathname}", "${pathname}")], able, "a school has"),
    "a-scheme-of-the-web-returns": ([(A, " && !webSchemes.has(value);", ";")], contract, "refuses"),
    "a-scheme-of-a-document-returns": ([(A, "!documentSchemes.has(value) && ", "")], contract, "refuses"),
    "a-page-has-any-address": ([(B + "attempt.ts", "Schema.String.check(Schema.makeFilter(isWebAddress, { expected: \"a web address\" }))", "Schema.String")], contract, "refuses"),
    "a-display-shows-nothing": ([(B + "attempt.ts", "Schema.Struct({ text: Id })])", "Schema.Struct({ text: Schema.String })])")], contract, "refuses"),
    "messaging-read-asks-for-post": ([(B + "capabilities.ts", "\"messaging.read\": \"history\"", "\"messaging.read\": \"post\"")], able, "capabilities.json"),
    "two-operations-have-one-name": ([(B + "capabilities.ts", "        isUnique(operations.map(({ name }) => name)) &&\n", "")], able, "one operation"),
    "two-routes-have-one-id": ([(B + "capabilities.ts", "        isUnique(routes.map(({ id }) => id)) &&\n", "")], able, "one route"),
    "one-route-has-two-answers": ([(B + "capabilities.ts", "        isUnique(messaging.map(({ capability, route }) => `${capability} ${route}`)) &&\n", "")], able, "own chat"),
    "one-change-has-two-deliveries": ([(B + "capabilities.ts", " &&\n        isUnique(deliveries.flatMap(({ scope, changeKinds }) => changeKinds.map((kind) => `${scope} ${kind}`)))", "")], able, "kind of change"),
    "a-lost-answer-proves-a-rejection": ([(P, "reason.retry !== \"uncertain\" && ", "")], contract, "refuses"),
    "an-unreadable-answer-proves-a-rejection": ([(P, " && reason._tag !== \"InvalidResponse\"", "")], contract, "refuses"),
    "a-receipt-belongs-to-nothing": ([(P, "messageId !== undefined || (request !== undefined && upTo === undefined)", "messageId !== undefined || upTo === undefined")], contract, "refuses"),
    "a-write-stands-for-all-before-it": ([(P, "(request !== undefined && upTo === undefined)", "request !== undefined")], contract, "refuses"),
    "a-state-of-a-recipient-is-missing": ([(P, "[\"accepted\", \"refused\", ", "[\"accepted\", ")], contract, "comes back"),
    "a-state-of-a-connection-is-missing": ([(B + "connect.ts", "\"replaced\", \"outdated\", \"incompatible\"]", "\"replaced\", \"outdated\"]")], contract, "comes back"),
    "a-new-reaction-has-no-sign": ([(B + "connect.ts", "ReactionAdded: { ...reaction, emoji: Id }", "ReactionAdded: { ...reaction, emoji: Schema.optionalKey(Id) }")], contract, "refuses"),
    "a-removal-names-its-sign": ([(B + "connect.ts", "ReactionRemoved: { ...reaction, emoji: Schema.optionalKey(Id) }", "ReactionRemoved: { ...reaction, emoji: Id }")], contract, "comes back"),
    "only-an-asked-history-ends": ([(B + "connect.ts", "HistoryDone: { request: Schema.optionalKey(HistoryRequestId)", "HistoryDone: { request: HistoryRequestId")], contract, "comes back"),
    "a-history-starts-only-at-a-page": ([(B + "history.ts", "Schema.Union([Position, KnownMessage])", "Position")], contract, "comes back"),
    "a-history-asks-for-no-message": ([(B + "history.ts", "limit: Schema.Int.check(Schema.isGreaterThan(0))", "limit: Schema.Int")], contract, "refuses"),
    "main-knows-no-conformance-job": ([(R, "shapes: [checks, [...checks, \"test:bridge-conformance\"]]", "shapes: [checks]")], "./scripts/required.test.ts", "conformance"),
    "main-asks-for-the-conformance-job-now": ([(R, "shapes: [checks, [...checks, \"test:bridge-conformance\"]]", "shapes: [[...checks, \"test:bridge-conformance\"]]")], "./scripts/required.test.ts", "verdict of ci"),
    "a-type-from-a-bridge-is-no-import": ([(C, "      const absolute = path.join(root, file);\n      const typed = typeOnly ?", "      if (typeOnly) return;\n      const absolute = path.join(root, file);\n      const typed = typeOnly ?")], "./scripts/check-boundaries.test.ts", "loads a bridge"),
}

def sh(only, files):
    return subprocess.run(["bun", "test", "--timeout", "60000", "-t", only, *files], capture_output=True, text=True, encoding="utf-8", errors="replace", shell=False)


def read(path):
    return open(path, encoding="utf-8", newline="").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


wrong = [(name, path, read(path).count(old)) for name, (edits, _, _) in faults.items() for path, old, _ in edits if read(path).count(old) != 1]
if wrong:
    print("These faults do not hit exactly one place:", wrong)
    sys.exit(1)
share, shares = (int(part) for part in os.environ.get("SHARE", "1/1").split("/"))
if dry:
    print(f"{len(faults)} faults, each hits one place")
    sys.exit(0)


def red(output):
    return sorted(set(re.findall(r"^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$", output, re.M)))


mine = list(faults.values())[share - 1 :: shares]
control = sh("|".join(sorted({re.escape(only) for _, _, only in mine})), sorted({file for _, file, _ in mine}))
print("control", control.returncode, red(control.stdout + control.stderr), flush=True)
missed = [] if control.returncode == 0 else ["control"]
if missed:
    print((control.stdout + control.stderr)[-6000:], flush=True)
for name, (edits, file, only) in list(faults.items())[share - 1 :: shares]:
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    run = sh(only, [file])
    for path, text in before.items():
        write(path, text)
    tests = red(run.stdout + run.stderr)
    print(f"{name}: exit {run.returncode}, {len(tests)} red", *[f"\n    {test}" for test in tests], flush=True)
    if run.returncode == 0 or not tests:
        missed.append(name)
        print((run.stdout + run.stderr)[-3000:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
