import os, re, subprocess, sys, time

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
shard, shards = (int(part) for part in next((arg for arg in sys.argv[1:] if "/" in arg), "1/1").split("/"))
only = next((arg.split("=")[1].split(",") for arg in sys.argv if arg.startswith("--only=")), None)

E = "apps/desktop/src/effect/"
DIALOG = E + "assistant-connect.ts"
RUN = E + "assistant-connect-run.ts"
SCREEN = E + "assistant-connect-screen.ts"
SHARED = E + "assistant-dialog.ts"
END = E + "assistant-disconnect.ts"
ENDRUN = E + "assistant-disconnect-run.ts"
ENDSCREEN = E + "assistant-disconnect-screen.ts"
REPORTS = "packages/actions/reports.ts"
PROGRAMS = E + "assistant-programs.ts"
SITES = E + "assistant-sites.ts"
STATE = E + "assistant-state.ts"
APP = E + "App.ts"
LIST = E + "pages/Assistants.ts"
PAGE = E + "pages/Assistant.ts"
CATALOG = E + "catalog.ts"
KIT = E + "ui/dialog.ts"
LINES = E + "pages/lines.ts"
CLIENTS = "packages/actions/clients.ts"
ACTIONS = "apps/engine/src/actions.ts"
ERRORS = "packages/contracts/errors.ts"

UNIT = "bun test --timeout 30000 ./apps/desktop/src/effect/assistant-state.test.ts ./apps/desktop/src/effect/assistant-connect-screen.test.ts ./apps/desktop/src/effect/assistant-disconnect-screen.test.ts ./packages/actions/clients.test.ts"
REPORT = "bun test --timeout 30000 ./packages/actions/reports.test.ts"
ENGINE = "bun test --timeout 60000 ./apps/engine/src/client-connect.test.ts ./packages/contracts/errors.test.ts"


def ui(title, project="chromium"):
    return ("ui", title, project)


def real(title):
    return ("real", title, "")


faults = {
    "refused-rows-are-offered": (ui("offers the ones that OwnMCP can connect"), [(SCREEN, 'state: program.offered ? "free" : "refused"', 'state: "free"')]),
    "disconnected-reads-connected": (ui("offers an assistant again"), [(SCREEN, "held.id === profile && held.disconnected !== true", "held.id === profile")]),
    "other-installation-reads-connected": (ui("offers an assistant again"), [(SCREEN, 'registration.state === "valid" ? [registration.profile]', '"profile" in registration ? [registration.profile]')]),
    "none-found-says-nothing": (ui("says that it found none"), [(DIALOG, "seen !== null && rows.length === 0 ? statusLine(h, copy.none) : null", "null")]),
    "dialog-reads-once-a-minute": (ui("says that it found none"), [(DIALOG, "export const often = 5_000;", "export const often = 60_000;")]),
    "what-to-install-only-when-none-is-found": (ui("says what to install when"), [(DIALOG, 'rows.every(({ state }) => state === "refused")', "rows.length === 0")]),
    "a-failed-read-empties-the-rows": (ui("keeps its rows under the reason"), [(DIALOG, "Failed: ({ failure, at }) => $.evolve({ failure, now: at }),", "Failed: ({ failure, at }) => $.evolve({ seen: null, failure, now: at }),")]),
    "the-dialog-does-not-say-that-ownmcp-starts": (ui("says that OwnMCP starts"), [(DIALOG, "waitingOrFailure(h, seen === null ? h.props.waiting : null, model.failure)", "waitingOrFailure(h, null, model.failure)")]),
    "the-dialog-hides-a-failed-read": (ui("the words of a stopped engine"), [(DIALOG, "waitingOrFailure(h, seen === null ? h.props.waiting : null, model.failure)", "waitingOrFailure(h, seen === null ? h.props.waiting : null, null)")]),
    "two-buttons-on-the-empty-page": (ui("is one button on the empty page"), [(APP, 'model.route._tag === "Assistants" && model.hasAssistants', 'model.route._tag === "Assistants"')]),
    "the-focus-gets-lost": (ui("moves the focus to the heading"), [(APP, "$.evolve({}).run(KeepFocus.make().pipe(Command.asNoop))", "$")]),
    "the-dialog-stays-after-a-link": (ui("with no account leads"), [(APP, "removal: \"closed\", choosing: false,", "removal: \"closed\",")]),
    "no-sign-that-it-works": (ui("goes from Connecting"), [(DIALOG, "running && connection.client === client ? copy.connecting : copy.connect", "copy.connect")]),
    "other-rows-stay-free-while-connecting": (ui("goes on when the person closes"), [(DIALOG, 'class: "shrink-0", props: { disabled: running,', 'class: "shrink-0", props: { disabled: running && connection.client === client,')]),
    "two-presses-start-twice": (ui("starts once for two presses"), [(RUN, 'now?.step === "connecting" ? ([false, now] as const) :', 'now?.step === "answered" ? ([false, now] as const) :')]),
    "the-connect-ends-with-its-button": (ui("goes from Connecting"), [(RUN, "yield* Effect.forkDetach(", "yield* Effect.forkChild(")]),
    "closing-forgets-a-running-connect": (ui("goes on when the person closes"), [(RUN, '(now?.step === "connecting" ? now : null)', "null")]),
    "closing-keeps-the-result": (ui("forgets the reason once"), [(DIALOG, "$.emit(ConnectEvents.Closed()).run(ForgetConnection.make().pipe(Command.asNoop))", "$.emit(ConnectEvents.Closed())")]),
    "the-result-goes-before-the-dialog": (ui("shows its answer until the dialog"), [(DIALOG, "RequestedClose: () => $.emit(ConnectEvents.Dismissed()),", "RequestedClose: () => $.emit(ConnectEvents.Dismissed()).run(ForgetConnection.make().pipe(Command.asNoop)),")]),
    "the-list-reads-once-a-minute": (ui("shows in the list within seconds"), [(APP, "const every = model.choosing || connecting || leavingNow ? often : minute;", "const every = minute;")]),
    "the-list-reads-slowly-after-closing": (ui("shows in the list within seconds"), [(APP, "const every = model.choosing || connecting || leavingNow ? often : minute;", "const every = model.choosing || leavingNow ? often : minute;")]),
    "the-hint-after-one-minute": (ui("names the settings folder after ten minutes"), [(SCREEN, "const waits = 10 * 60_000;", "const waits = 60_000;")]),
    "codex-in-the-app-is-named-codex": (ui("found only in the ChatGPT app"), [(DIALOG, 'client === "codex-desktop" ? "ChatGPT" : name', "name")]),
    "a-lost-entry-is-not-told": (ui("says what else changed"), [(DIALOG, '...("changed" in result ? affected(result) : []),', "")]),
    "asks-about-an-account-that-is-not-there": (ui("with no account"), [(DIALOG, "use === null || use.sites.length > 0", "true")]),
    "no-account-reads-as-no-access": (ui("with no account leads"), [(SITES, "hasAccounts: known.accounts.some(({ state }) => removable(state))", "hasAccounts: true")]),
    "another-entry-has-no-reason": (ui("another entry has the name"), [(DIALOG, 'if (connection.step === "stopped") return failureText(connection.error, connecting(name));', 'if (connection.step === "stopped") return null;')]),
    "the-reason-speaks-of-the-page": (ui("the engine stopped"), [(DIALOG, "failureText(connection.error, connecting(name))", "failureText(connection.error, places.assistants)")]),
    "a-lost-answer-promises-nothing": (ui("the answer got lost"), [(CATALOG, "look: `${name} may already be connected. This list shows its real state in a few seconds.`", "look: `${name} is not connected.`")]),
    "an-old-program-has-no-reason": (ui("the program is too old"), [(DIALOG, 'if (result.state === "not_supported") return copy.unsupported(name, result.build);', "")]),
    "an-unreadable-file-reads-unfinished": (ui("the file cannot be read any more"), [(DIALOG, 'result.observed === "unreadable" ? copy.unreadable(result.destination) : ', "")]),
    "an-unfinished-change-reads-added": (ui("the last change did not finish"), [(SCREEN, 'result.state === "unresolved" || result.state === "not_supported"', 'result.state === "not_supported"')]),
    "a-path-with-a-space-is-not-quoted": (ui("copies the command that it shows"), [(SHARED, ".map(commandLine).join", '.map((parts) => parts.join(" ")).join')]),
    "a-copy-gives-no-sign": (ui("copies the command that it shows"), [(SHARED, "copied === null ? null : copied ? copy.copied : copy.uncopied", "copied === false ? copy.uncopied : null")]),
    "a-failed-copy-hides-the-text": (ui("shows the text when the copy did not work"), [(DIALOG, "unfolded: $.model.unfolded || !done", "unfolded: $.model.unfolded")]),
    "the-command-that-comes-first-is-missing": (ui("has two commands"), [(SHARED, "[...(commandBefore === undefined ? [] : [commandBefore]), command]", "[command]")]),
    "adding-and-replacing-are-swapped": (ui("without a command"), [(DIALOG, 'reason === "replacement" ?', 'reason !== "replacement" ?')]),
    "the-mac-gets-the-words-of-linux": (ui("names the Terminal app", "chromium-macos"), [(DIALOG, 'paste: mac ? "Copy the text, paste it into the Terminal app and press Return." : ', "paste: ")]),
    "access-that-came-back-is-not-told": (ui("names the one that the engine names and asks first"), [(DIALOG, ', ...("alsoConnected" in result ? accessBack(result.alsoConnected) : [])', "")]),
    "another-one-is-not-told": (ui("nobody can read and asks first"), [(DIALOG, "...(more ? [", "...(more && names.length === 0 ? [")]),
    "a-disconnected-assistant-has-no-way-back": (ui("because it is disconnected"), [(PAGE, "if (profile.disconnected === true) return `${name} is disconnected`;", "")]),
    "another-installation-has-no-badge": (ui("has the badge Needs setup"), [(LIST, 'standing === "needsSetup" ? [SetupBadge(h)] : ', "")]),
    "the-empty-page-shows-another-logo": (ui("shows the logos of the assistants"), [(LIST, 'ProgramLogo(h, { id: "codex-cli" })', 'ProgramLogo(h, { id: "claude-desktop" })')]),
    "a-long-path-leaves-the-dialog": (ui("fits a window of 390 px"), [(SHARED, 'DialogDescription(h, dialog).class("text-pretty wrap-anywhere")', 'DialogDescription(h, dialog).class("text-pretty")')]),
    "a-long-line-leaves-the-dialog": (ui("fits a window of 390 px"), [(SHARED, 'text-muted-foreground text-sm leading-5 text-pretty wrap-anywhere', 'text-muted-foreground text-sm leading-5 text-pretty')]),
    "a-long-text-leaves-the-dialog": (ui("fits a window of 390 px"), [(SHARED, 'whitespace-pre-wrap wrap-anywhere', 'whitespace-pre')]),
    "a-long-row-leaves-the-dialog": (ui("fits a window of 390 px"), [(DIALOG, 'h.span.class("text-muted-foreground text-xs leading-4 text-pretty")', 'h.span.class("text-muted-foreground truncate text-xs leading-4")')]),
    "a-long-refusal-leaves-the-dialog": (ui("fits a window of 390 px"), [(LINES, 'text-destructive text-sm wrap-anywhere', 'text-destructive text-sm')]),
    "the-portal-has-no-frame": (ui("ends with Escape"), [(DIALOG, 'h.div.class("contents").children(DialogContent(', "[DialogContent("), (DIALOG, "...content(dialog))),", "...content(dialog))][0]!,")]),
    "a-moved-entry-is-not-seen": (UNIT, [(STATE, 'if (held.includes("other_installation")) return "needsSetup";', "")]),
    "an-old-program-is-not-seen": (UNIT, [(STATE, 'if (held.includes("needs_version_after")) return "tooOld";', "")]),
    "a-disconnected-one-without-an-entry-stays": (UNIT, [(STATE, 'return gone ? "gone" : "disconnected";', 'return "disconnected";')]),
    "one-missing-entry-hides-codex": (UNIT, [(STATE, "return naming.length > 0 ? naming : setup", "return setup")]),
    "a-call-counts-as-use": (UNIT, [(STATE, "const lastUse = ({ answeredAt }: ListedProfile, now: number)", "const lastUse = ({ usedAt: answeredAt }: ListedProfile, now: number)")]),
    "an-entry-of-another-profile-counts": (UNIT, [(STATE, "return naming.length > 0 ? naming : setup.filter((held) => !isNamed(held.registration) && isOf(profile)(held));", "return naming.length > 0 ? naming : setup.filter(isOf(profile));")]),
    "an-unused-default-profile-is-listed": (UNIT, [(STATE, 'profile.id === defaultProfile ? profile.usedAt !== undefined : standing !== "gone"', 'standing !== "gone"')]),
    "an-entry-without-its-profile-reads-connected": (UNIT, [(SCREEN, ".find((profile) => seen.profiles.some((held) => held.id === profile && held.disconnected !== true));", ".find((profile) => seen.profiles.every((held) => held.id !== profile || held.disconnected !== true));")]),
    "only-the-command-of-codex-counts": (UNIT, [(SCREEN, "const client = program.clients.find((id) =>", "const client = program.clients.slice(0, 1).find((id) =>")]),
    "one-system-speaks-for-all": (UNIT, [(CLIENTS, "row.client === client && row.system === system && row.operation === \"accountRead\"", "row.client === client && row.operation === \"accountRead\"")]),
    "a-write-counts-as-a-read": (UNIT, [(CLIENTS, "row.client === client && row.system === system && row.operation === \"accountRead\"", "row.client === client && row.system === system")]),
    "real-an-entry-is-not-seen-as-connected": (real("a person connects Claude Code"), [(SCREEN, "uses.answeredAt > before.answeredAt", "uses.answeredAt > at + 600_000")]),
    "real-a-changed-entry-has-no-reason": (real("an entry that a person changed by hand"), [(DIALOG, "refusal === null ? null : failureLine(h, refusal),", "")]),
    "codex-in-the-app-asks-for-its-command": (ui("found only in the ChatGPT app"), [(DIALOG, "ConnectMessage.ClickedConnect({ client, confirmed: null })", "ConnectMessage.ClickedConnect({ client: shown.id, confirmed: null })")]),
    "access-comes-back-without-a-word": (ui("asks first"), [(RUN, "others: confirmed !== null", "others: true")]),
    "the-question-asks-again": (ui("asks first"), [(DIALOG, "ConnectMessage.ClickedConnect({ client, confirmed: question })", "ConnectMessage.ClickedConnect({ client, confirmed: null })")]),
    "the-question-names-nobody": (ui("asks first"), [(DIALOG, "const names = question.returning.map((id) => nameOf({ id }));", "const names: ReadonlyArray<string> = [];")]),
    "unread-settings-are-not-told": (ui("asks first"), [(DIALOG, "question.unread.length > 0", "false")]),
    "the-question-goes-while-it-works": (ui("asks first"), [(SCREEN, "return connection.confirmed ?? undefined;", "return undefined;")]),
    "every-wrong-value-asks": (ui("asks nothing for another wrong value"), [(SCREEN, "? connection.error.profile : undefined", '? (connection.error.profile ?? { id: "claude-code", returning: [], unread: [] }) : undefined')]),
    "connect-again-takes-another-profile": (ui("connects its own profile again there"), [(APP, "ConnectAssistant.make({ client, profile, confirmed: null })", "ConnectAssistant.make({ client, profile: null, confirmed: null })")]),
    "connect-again-asks-about-another-profile": (ui("on the page of an assistant asks about its profile"), [(APP, "ConnectAssistant.make({ client, profile, confirmed: null })", "ConnectAssistant.make({ client, profile: null, confirmed: null })")]),
    "the-yes-opens-another-profile": (ui("on the page of an assistant asks about its profile"), [(RUN, "const named = confirmed?.id ?? profile;", "const named = profile;")]),
    "the-profile-in-the-answer-is-ignored": (ui("follows the profile that the engine chose"), [(RUN, '("profile" in result ? result.profile : undefined) ?? named ?? programOf(client).id', "named ?? programOf(client).id")]),
    "the-use-before-comes-from-another-profile": (ui("follows the profile that the engine chose"), [(RUN, "profiles.find(({ id }) => id === connected)", "profiles.find(({ id }) => id === programOf(client).id)")]),
    "a-shared-profile-reads-connected": (ui("never says that this one opened OwnMCP"), [(SCREEN, "if (!shared && uses.answeredAt > before.answeredAt)", "if (uses.answeredAt > before.answeredAt)")]),
    "a-shared-profile-reads-opened": (ui("never says that this one opened OwnMCP"), [(SCREEN, "if (!shared && uses.usedAt > before.usedAt)", "if (uses.usedAt > before.usedAt)")]),
    "a-second-press-answers": (ui("takes no answer in the first second, neither"), [(DIALOG, "disabled: running || !armed", "disabled: running")]),
    "half-a-second-is-enough": (ui("takes no answer in the first second, neither"), [(SHARED, 'const untilArmed = "1 second";', 'const untilArmed = "500 millis";')]),
    "the-next-question-takes-a-press-at-once": (ui("takes no answer in the first second, neither"), [(DIALOG, "$.evolve({ connection, armed: false, unfolded: false, copied: null })", "$.evolve({ connection, unfolded: false, copied: null })")]),
    "the-button-loses-the-focus": (ui("takes no answer in the first second, neither"), [(DIALOG, "disabled: running || !armed, focusableWhenDisabled: true", "disabled: running || !armed")]),
    "the-second-passes-while-the-dialog-is-closed": (ui("after the person opens the dialog on it"), [(DIALOG, "const asks = open && !armed", "const asks = !armed")]),
    "an-earlier-call-counts-as-opened": (ui("that OwnMCP already knows waits"), [(SCREEN, "if (!shared && uses.usedAt > before.usedAt)", "if (!shared && uses.usedAt > 0)")]),
    "an-earlier-read-counts-as-connected": (ui("that OwnMCP already knows waits"), [(SCREEN, "if (!shared && uses.answeredAt > before.answeredAt)", "if (!shared && uses.answeredAt > 0)")]),
    "opened-reads-as-connected": (ui("goes from Connecting"), [(SCREEN, 'before.usedAt) return { kind: "opened"', 'before.usedAt) return { kind: "read"')]),
    "no-hint-after-ten-minutes": (ui("names the settings folder after ten minutes"), [(SCREEN, "silent: uses.usedAt <= before.usedAt && now - at > waits", "silent: false")]),
    "the-step-does-not-notice-the-entry": (ui("copies the command that it shows"), [(SCREEN, "(seen === null || connectedAs(seen, id) !== profile)", "(seen === null || at > 0)")]),
    "the-step-ends-for-another-profile": (UNIT, [(SCREEN, "connectedAs(seen, id) !== profile", "connectedAs(seen, id) === undefined")]),
    "the-use-of-another-ends-the-step": (UNIT, [(SCREEN, 'if (result.state === "client_managed" && (', 'if (result.state === "client_managed" && !((seen?.profiles.find((held) => held.id === profile)?.usedAt ?? null) !== null) && (')]),
    "the-answer-forgets-the-question": (ui("never says that this one opened OwnMCP"), [(RUN, '{ step: "answered", client, confirmed, at: Date.now(), ...answer }', '{ step: "answered", client, confirmed: null, at: Date.now(), ...answer }')]),
    "the-step-stays-after-a-read": (UNIT, [(SCREEN, "if (!shared && uses.answeredAt > before.answeredAt)", 'if (!shared && result.state !== "client_managed" && uses.answeredAt > before.answeredAt)')]),
    "the-step-stays-after-a-call": (UNIT, [(SCREEN, "if (!shared && uses.usedAt > before.usedAt)", 'if (!shared && result.state !== "client_managed" && uses.usedAt > before.usedAt)')]),
    "the-read-of-another-ends-the-step": (UNIT, [(SCREEN, "if (!shared && uses.answeredAt > before.answeredAt)", 'if ((!shared || result.state === "client_managed") && uses.answeredAt > before.answeredAt)')]),
    "the-confirmed-question-is-forgotten": (UNIT, [(SCREEN, "const shared = confirmed !== null || (", "const shared = (")]),
    "the-assistants-of-the-profile-are-not-counted": (UNIT, [(SCREEN, "held.programs?.some((other) => other !== id) === true", "held.programs === null")]),
    "the-settings-of-the-others-are-not-read": (UNIT, [(SCREEN, "registration.profile === profile && programOf(client).id !== id", "registration.profile === null")]),
    "both-halves-of-codex-count-as-two": (UNIT, [(SCREEN, "registration.profile === profile && programOf(client).id !== id", "registration.profile === profile && client !== id")]),
    "a-used-profile-is-called-silent": (UNIT, [(SCREEN, "silent: uses.usedAt <= before.usedAt && now - at > waits", "silent: now - at > waits")]),
    "the-refusal-keeps-the-profile-for-itself": (ENGINE, [(ACTIONS, 'paths: ["/others"], ...asked });', 'paths: ["/others"] });')]),
    "the-refusal-names-another-profile": (ENGINE, [(ACTIONS, "returningTo({ id, ...back })", "returningTo({ id: program, ...back })")]),
    "unread-counts-as-returning": (ENGINE, [(ACTIONS, "returningTo({ id, ...back })", "returningTo({ id, returning: [...returning, ...back.unread], unread: [] })")]),
    "an-assistant-may-connect": (ENGINE, [(ACTIONS, 'if (principal._tag !== "Owner") return yield* Effect.fail(grantDenied);\n    return yield* use(', "return yield* use(")]),
    "the-tool-result-tells-the-profile": (ENGINE, [(ERRORS, "details: Schema.Struct({ paths: Schema.Array(JsonPointer), read", "details: Schema.Struct({ paths: Schema.Array(JsonPointer), profile: Schema.optionalKey(ClosedProfile), read"), (ERRORS, "details: { paths: error.paths ?? [],", "details: { paths: error.paths ?? [], ...(error.profile === undefined ? {} : { profile: error.profile }),")]),
    "real-access-comes-back-without-a-word": (real("a connect that gives Codex its access back"), [(RUN, "others: confirmed !== null", "others: true")]),
    "real-connect-again-does-nothing": (real("an entry of another installation"), [(APP, "$.evolve({ choosing: true }).run(ConnectAssistant.make({ client, profile, confirmed: null }).pipe(Command.asNoop))", "$.evolve({ choosing: true })")]),
    "real-a-second-press-answers": (real("two more presses at the point"), [(DIALOG, "disabled: running || !armed", "disabled: running")]),
    "real-the-yes-opens-another-profile": (real("the question names the assistant of the profile that opens"), [(ACTIONS, "returningTo({ id, ...back })", "returningTo({ id: program, ...back })")]),
    "u43-a-changed-default-page-has-the-button": (ui("is not there for an assistant without a name"), [(PAGE, "client === null || profile.id === defaultProfile ? null", "client === null ? null")]),
    "u43-the-button-stays-after-the-end": (ui("is not there for one that is disconnected already"), [(APP, "leaves !== null && (!leaves.ended || leavingStep !== undefined)", "leaves !== null")]),
    "u43-the-page-does-not-say-disconnected": (ui("is Connect again on the page of one whose entry is gone"), [(PAGE, "if (profile.disconnected === true) return `${name} is disconnected`;", 'if (standing === "disconnected") return `${name} is disconnected`;')]),
    "u43-the-line-forgets-disconnected": (UNIT, [(STATE, 'return profile.disconnected === true ? wordOf("disconnected") : lastUse(profile, now);', "return lastUse(profile, now);")]),
    "u43-the-first-yes-takes-the-others-too": (ui("names one and asks a second time"), [(ENDRUN, "others: confirmed !== null", "others: true")]),
    "u43-the-second-yes-asks-again": (ui("names one and asks a second time"), [(END, 'screen.kind === "others" ? others : null, null)', "null, null)")]),
    "u43-the-second-question-names-nobody": (ui("asks a second time"), [(END, "const names = others.map((id) => nameOf({ id }));", "const names: ReadonlyArray<string> = [];")]),
    "u43-the-second-question-goes-while-it-works": (UNIT, [(ENDSCREEN, "const others = running ? confirmed : othersIn(disconnection.error);", "const others = running ? null : othersIn(disconnection.error);")]),
    "u43-another-wrong-value-asks": (UNIT, [(ENDRUN, '? error.alsoEnds : undefined', '? (error.alsoEnds ?? []) : undefined')]),
    "u43-the-end-changes-something-before-the-yes": (ui("says what ends and what stays"), [(APP, "return outdated ? opened.run(ForgetDisconnection.make({ client }).pipe(Command.asNoop)) : opened;", "return opened.run(DisconnectAssistant.make({ client, confirmed: null, before: null }).pipe(Command.asNoop));"), (APP, "import { disconnections, ForgetDisconnection, Running }", "import { DisconnectAssistant, disconnections, Running }")]),
    "u43-the-answer-closes-the-dialog": (ui("ends with the list behind it"), [(APP, 'asksToLeave: $.model.toList && route._tag === "Assistants"', "asksToLeave: false")]),
    "u43-the-answer-stays-on-the-page": (ui("ends with the list behind it"), [(END, 'disconnection?.step === "answered" ? next.emit(DisconnectEvents.Ended()) : next', 'disconnection === null ? next.emit(DisconnectEvents.Ended()) : next')]),
    "u43-the-focus-gets-lost": (ui("ends with the list behind it"), [(APP, "Dismissed: () => AppMessage.DismissedDisconnect(), Closed: () => AppMessage.ClosedDialog()", "Dismissed: () => AppMessage.DismissedDisconnect(), Closed: () => AppMessage.DismissedDisconnect()")]),
    "u43-two-presses-start-twice": (ui("a disconnect starts once for two presses"), [(ENDRUN, 'held.get(id)?.step === "disconnecting" ? ([false, held] as const)', 'held.get(id)?.step === "answered" ? ([false, held] as const)')]),
    "u43-no-reason-after-five-seconds": (ui("says why it takes longer"), [(END, "late ? statusLine(h, copy.late) : null", "null")]),
    "u43-the-reason-comes-at-once": (ui("says why it takes longer"), [(ENDRUN, 'const soon = "5 seconds";', 'const soon = "1 second";')]),
    "u43-closing-forgets-a-running-end": (ui("goes on when the person closes the dialog, shows"), [(ENDRUN, '(held.get(id)?.step === "disconnecting" ? held : new Map(', '(held.get(id)?.step === "answered" ? held : new Map(')]),
    "u43-the-end-stops-with-its-dialog": (ui("goes on when the person closes the dialog, shows"), [(ENDRUN, "yield* Effect.forkDetach(", "yield* Effect.forkChild(")]),
    "u43-the-button-does-not-say-that-it-works": (ui("goes on when the person closes the dialog, shows"), [(APP, 'leavingStep === "disconnecting" ? disconnectLabel.running : disconnectLabel.idle', "disconnectLabel.idle")]),
    "u43-an-answer-nobody-saw-gets-lost": (ui("shows its answer to a person who comes back"), [(APP, "(!leaves.ended || leavingStep !== undefined)", "!leaves.ended")]),
    "u43-an-old-answer-comes-back": (ui("asks anew after the person connected"), [(APP, "return outdated ? opened.run(ForgetDisconnection.make({ client }).pipe(Command.asNoop)) : opened;", "return outdated ? opened : opened;")]),
    "u43-the-answer-goes-before-the-dialog": (ui("a disconnect shows its answer until the dialog"), [(END, "RequestedClose: () => $.emit(DisconnectEvents.Dismissed()),", "RequestedClose: () => ($.props.client === null ? $ : $.emit(DisconnectEvents.Dismissed()).run(ForgetDisconnection.make({ client: $.props.client }).pipe(Command.asNoop))),")]),
    "u43-the-reason-speaks-of-a-connect": (ui("a disconnect says that the engine stopped"), [(END, "failureText(failure.error, disconnecting(allOf([name, ...failure.others.map((id) => nameOf({ id }))]), failure.others.length > 0))", "failureText(failure.error, connecting(name))"), (END, "import { disconnecting, failureText }", "import { connecting, failureText }")]),
    "u43-a-failure-is-not-told": (ui("a disconnect says that the answer got lost"), [(END, "failure === null ? null : failureLine(h, failureText(failure.error, disconnecting(allOf([name, ...failure.others.map((id) => nameOf({ id }))]), failure.others.length > 0)))", "null")]),
    "u43-changed-and-unreadable-are-swapped": (ui("says that the entry is"), [(END, "copy.leftText[entry](name)", 'copy.leftText[entry === "changed" ? "unreadable" : entry === "unreadable" ? "changed" : entry](name)')]),
    "u43-the-command-is-not-there": (ui("copies the command that removes the entry"), [(END, "left?.step?.step.command === undefined ? null : textOf(left.step.step)", "null")]),
    "u43-the-step-names-no-file": (ui("names the entry and the file"), [(END, 'copy.remove(step.step.key, step.destination)', 'copy.remove(step.step.key, "")')]),
    "u43-the-mac-gets-the-words-of-linux": (ui("names the Terminal app", "chromium-macos"), [(END, 'mac ? "the Terminal app and press Return" : "a terminal and press Enter"', '"a terminal and press Enter"')]),
    "u43-try-again-takes-the-others": (ui("offers it again when the removal failed"), [(END, "press(screen, copy.again, false, null, result)", "press(screen, copy.again, false, [], result)")]),
    "u43-the-answer-goes-while-it-tries-again": (ui("offers it again when the removal failed"), [(END, "press(screen, copy.again, false, null, result)", "press(screen, copy.again, false, null, null)")]),
    "u43-an-unfinished-change-gives-a-step": (ui("read as foreign_entry"), [(ENDSCREEN, "return { entry: seenAs[result.observed], step: null, again: true };", "return { entry: seenAs[result.observed], step: { step: result.step, destination: result.destination }, again: true };")]),
    "u43-an-unfinished-change-has-no-second-try": (ui("read as foreign_entry"), [(ENDSCREEN, "step: null, again: true }", "step: null, again: false }")]),
    "u43-an-old-absent-reads-done": (ui("read as absent"), [(ENDSCREEN, 'case "unresolved":\n', 'case "unresolved":\n      if (result.observed === "absent") return null;\n')]),
    "u43-a-foreign-entry-reads-as-ours": (ui("read as foreign_entry"), [(ENDSCREEN, 'foreign_entry: "other"', 'foreign_entry: "there"')]),
    "real-u43-an-old-absent-reads-done": (real("after a connect that broke off"), [(ENDSCREEN, 'case "unresolved":\n', 'case "unresolved":\n      if (result.observed === "absent") return null;\n')]),
    "u43-a-failed-removal-has-no-way-on": (ui("offers it again when the removal failed"), [(END, 'left?.again === true', 'left?.entry === "changed"')]),
    "u43-the-second-failure-goes-back": (ui("keeps Try again after a second failure"), [(ENDSCREEN, 'return before === null ? { ...now, kind: "ask" } : { ...now, kind: "ended", result: before };', 'return before === null || !running ? { ...now, kind: "ask" } : { ...now, kind: "ended", result: before };')]),
    "u43-the-others-are-not-told": (ui("says what else ended"), [(END, "...accessEnded(result.alsoDisconnected), ", "")]),
    "u43-a-lost-entry-is-not-told": (ui("says what else ended"), [(END, '...("destination" in result ? affected(result) : []), ', "")]),
    "u43-the-stray-profile-is-not-told": (ui("says what else ended"), [(END, ", ...strayEnded(client, result.closedProfile)]", "]")]),
    "u43-the-setup-by-hand-leads-elsewhere": (ui("leads to the page of the setup by hand"), [(END, "params: { id: defaultProfile }", "params: { id: client }")]),
    "u43-the-dialog-stays-after-the-link": (ui("leads to the page of the setup by hand"), [(APP, 'asksToLeave: $.model.toList && route._tag === "Assistants"', "asksToLeave: $.model.asksToLeave")]),
    "u43-a-second-press-ends-the-others": (ui("neither from a double click"), [(END, 'screen.kind === "others" && !armed, screen.kind', "false, screen.kind")]),
    "u43-a-double-click-closes-the-second-question": (ui("neither from a double click"), [(KIT, "event.target instanceof Node && popup.contains(event.target)", "event.target instanceof Node && dialog.contains(event.target)")]),
    "u43-the-button-loses-the-focus": (ui("neither from a double click"), [(END, "disabled: running || off, focusableWhenDisabled: true", "disabled: running || off")]),
    "u43-cancel-keeps-the-question": (ui("starts with the first question the next time"), [(END, "$.emit(DisconnectEvents.Closed()).run(ForgetDisconnection.make({ client: $.props.client }).pipe(Command.asNoop))", "$.emit(DisconnectEvents.Closed())")]),
    "u43-the-page-reads-once-a-minute": (ui("the page reads the state again within seconds"), [(APP, "model.choosing || connecting || leavingNow ? often", "model.choosing || connecting ? often")]),
    "u43-a-long-file-name-leaves-the-dialog": (ui("fits a window of 600 px"), [(END, "text-muted-foreground text-pretty wrap-anywhere", "text-muted-foreground text-pretty")]),
    "u43-a-held-enter-presses-again": (ui("needs a new press for its answer"), [(KIT, "if (!event.repeat ||", "if (event.repeat || !event.repeat ||")]),
    "u43-a-held-tab-stops": (ui("lets the focus move on while the person holds Tab"), [(KIT, 'event.key !== "Enter" || ', "")]),
    "u43-old-names-come-back": (ui("starts with the first question when the names came"), [(APP, 'step === "asked" || (step', '(step')]),
    "u43-a-stored-failure-is-dropped": (ui("that failed after the person closed the dialog"), [(APP, 'step === "asked" || (step', 'step === "asked" || step === "stopped" || (step')]),
    "u43-a-changed-entry-promises-the-end": (ui("says that the entry is changed"), [(ENDSCREEN, 'new Set<Entry>(["changed", ', "new Set<Entry>([")]),
    "u43-an-unreadable-file-promises-the-end": (ui("says that the entry is unreadable"), [(ENDSCREEN, '"other", "unreadable"]', '"other"]')]),
    "u43-an-unread-old-result-promises-the-end": (ui("read as unreadable"), [(ENDSCREEN, '"other", "unreadable"]', '"other"]')]),
    "u43-the-report-promises-the-end": (REPORT, [(REPORTS, ": toCheck(entryLeft[result.reason]);", ": `${ended} ${entryLeft[result.reason]}`;")]),
    "u43-the-report-of-an-old-result-promises-the-end": (REPORT, [(REPORTS, 'result.observed === "unreadable" ? toCheck(entryLeft.unreadable) : ended', "ended")]),
    "u43-another-entry-promises-the-end": (ui("read as foreign_entry"), [(ENDSCREEN, '"changed", "other", ', '"changed", ')]),
    "u43-the-report-of-another-entry-promises-the-end": (REPORT, [(REPORTS, 'if (result.observed === "foreign_entry") return', 'if (result.observed === "absent") return')]),
    "u43-a-lost-answer-names-one": (ui("names the others too when the answer"), [(ENDSCREEN, "others: confirmed ?? []", "others: []")]),
    "u43-a-repeated-question-is-armed": (ui("neither from a double click"), [(END, "$.evolve({ disconnection, armed: false, ", "$.evolve({ disconnection, ")]),
    "u43-the-refusal-keeps-the-names-for-itself": (ENGINE, [(ACTIONS, "{ alsoEnds: others }", "{ alsoEnds: [] }")]),
    "real-u43-the-first-yes-takes-the-others-too": (real("changes nothing until the second yes"), [(ENDRUN, "others: confirmed !== null", "others: true")]),
    "real-u43-try-again-does-nothing": (real("Try again after a removal that failed"), [(END, "press(screen, copy.again, false, null, result)", "leave(dialog, copy.again)")]),
    "real-u43-the-one-that-joined-is-not-told": (real("an assistant that joins the profile"), [(ACTIONS, "{ alsoDisconnected: ended.others }", "{ alsoDisconnected: ended.others.slice(0, 1) }")]),
    "real-u43-a-changed-entry-reads-removed": (real("stays byte for byte"), [(ENDSCREEN, 'return { entry: result.reason, step: null, again: result.reason === "failed" };', "return null;")]),
    "real-u43-the-program-keeps-the-accounts": (real("its running program loses the accounts"), [(ENDRUN, 'session["client undo"]({ client, others: confirmed !== null })', 'session["client list"]({}).pipe(Effect.as({ state: "already_absent" as const, destination: "" }))')]),
}


def sh(cmd):
    return subprocess.run(["bash", "-c", cmd], capture_output=True, text=True, encoding="utf-8", errors="replace")


def read(path):
    return open(path, encoding="utf-8", newline="").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


wrong = [(name, path, read(path).count(old)) for name, (_, edits) in faults.items() for path, old, _ in edits if read(path).count(old) != 1]
if wrong:
    print("These faults do not hit exactly one place:", *wrong, sep="\n  ")
    sys.exit(1)
if dry:
    kinds = ["unit" if isinstance(test, str) else test[0] for test, _ in faults.values()]
    print(f"{len(faults)} faults, each hits one place:", {kind: kinds.count(kind) for kind in set(kinds)})
    sys.exit(0)

kind = sys.argv[1]


def command(test):
    if isinstance(test, str):
        return test
    where, title, project = test
    quoted = "'" + title.replace("'", "'\\''") + "'"
    if where == "ui":
        return f"cd apps/desktop && bunx playwright test --project={project} --workers=4 --max-failures=4 assistant -g {quoted}"
    return "xvfb-run -a -s '-screen 0 1280x1024x24 -noreset' bash -c \"openbox 2>/dev/null & until xprop -root _NET_SUPPORTING_WM_CHECK | grep -q 'window id'; do sleep 0.1; done; cd apps/desktop && bunx playwright test --config e2e/interface/playwright.config.ts --workers=4 cases/assistants -g '" + title + "'\""


def red(output):
    unit = re.findall(r"^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$", output, re.M)
    browser = re.findall(r"^\s+\d+\) (?:\[[a-z-]+\] › )?(.*?)\s*[─ ]*$", output, re.M)
    return sorted(set(unit + browser))


mine = [(name, fault) for name, fault in faults.items() if ("unit" if isinstance(fault[0], str) else fault[0][0]) == kind and (only is None or name in only)][shard - 1 :: shards]
missed = []
for test in dict.fromkeys(fault[0] for _, fault in mine):
    control = sh(command(test))
    text = control.stdout + control.stderr
    ran = re.search(r"^\s*([1-9]\d*) (?:pass|passed)\b", text, re.M)
    print("control", control.returncode, test if isinstance(test, tuple) else "unit", ran.group(0).strip() if ran else "NONE", red(text), flush=True)
    if control.returncode != 0 or not ran:
        missed.append(f"control {test}")
        print(text[-3000:], flush=True)
for name, (test, edits) in mine:
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    began = time.monotonic()
    run = sh(command(test))
    for path, text in before.items():
        write(path, text)
    text = run.stdout + run.stderr
    tests = red(text)
    print(f"{name}: exit {run.returncode}, {len(tests)} red, {time.monotonic() - began:.0f} s", *[f"\n    {line}" for line in tests], flush=True)
    if run.returncode == 0 or not tests:
        missed.append(name)
        print(text[-3000:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
