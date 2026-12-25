import fs from "node:fs";

type Fault = { readonly point: string; readonly file: string; readonly old: string; readonly put: string; readonly suite: string; readonly name?: string };

const configurator = "apps/engine/src/clients/configurator.ts";
const programs = "apps/engine/src/clients/programs.ts";
const layer = "apps/engine/src/clients/layer.ts";
const document = "apps/engine/src/clients/document.ts";
const e2e = "./apps/engine/test/connect-client.ts";
const profiles = "apps/engine/src/profiles.ts";
const store = "./apps/engine/src/profiles.test.ts";
const daemon = "./apps/engine/src/installation-check.test.ts";
const unit = "./apps/engine/src/client-connect.test.ts";

const faults: ReadonlyArray<Fault> = [
  { point: "1 own test skipped", file: configurator, old: "(answers ? Effect.void :", put: "(answers || true ? Effect.void :", suite: e2e, name: "own side" },
  { point: "1 any answer counts", file: programs, old: "return isDiscovery(answer) && answer.supportedVersions.includes(protocolRevision);", put: "return answer !== null;", suite: e2e, name: "own side" },
  { point: "1 own test moves usedAt", file: "apps/engine/src/daemon.ts", old: "Option.contains(name, ownTest) ? Effect.void : ", put: "", suite: "./apps/engine/src/installation-check.test.ts", name: "own test" },
  { point: "1 failed own test keeps the profile", file: profiles, old: "(done ? oneEnding.withPermit(Effect.uninterruptible(wayBack)) : Effect.void)", put: "Effect.void", suite: unit, name: "own test" },
  { point: "2 no look right before the write", file: programs, old: "if ((entry === undefined ? undefined : fingerprintOf(entry)) !== expected) return;", put: "", suite: e2e, name: "takes the name" },
  { point: "2 no expected version", file: programs, old: ", expectedVersion: user.version }", put: " }", suite: e2e, name: "takes the name" },
  { point: "2 foreign counts as outdated", file: configurator, old: "commandOf(entry) === settings.command && argumentAfter(entry", put: "argumentAfter(entry", suite: e2e, name: "foreign entry yields" },
  { point: "2 other profile not replaced", file: configurator, old: "=> isOwn(entry) || (settings", put: "=> (settings", suite: e2e, name: "own entry of" },
  { point: "2 Claude Code replaced without remove", file: configurator, old: 'fingerprintIn(seen) !== undefined && vendor.writer === "commands"', put: "false", suite: e2e, name: "own entry of" },
  { point: "2 extras of an older entry lost", file: configurator, old: '|| (vendor.writer === "commands" && !isWhole(client, wanted, present))', put: "", suite: e2e, name: "keeps the file as it is" },
  { point: "3 nothing compared", file: configurator, old: "const changed = Object.keys(others).filter((name) => left[name] !== others[name]);", put: "const changed: string[] = left === others ? [] : [];", suite: e2e, name: "is named in the answer" },
  { point: "3 only missing ones compared", file: configurator, old: "left[name] !== others[name]", put: "left[name] === undefined", suite: e2e, name: "is named in the answer" },
  { point: "3 other Codex settings ignored", file: document, old: '...(format.format === "toml" ? fingerprintsOf(settings) : {})', put: "", suite: e2e, name: "is named in the answer" },
  { point: "3 goes on after a damage", file: configurator, old: "if (changed.length > 0 || (launch", put: "if ((launch", suite: e2e, name: "not asked to add" },
  { point: "3 broken file counts as absent", file: configurator, old: "if (Option.isNone(seen)) return { after: undefined, changed: Object.keys(others) };\n        after = seen.value;", put: 'after = Option.getOrElse(seen, (): Seen => ({ _tag: "Absent", directory: true }));', suite: e2e, name: "breaks the file" },
  { point: "4 a copy is kept", file: configurator, old: '      yield* reached("connect:asked");', put: '      yield* Effect.flatMap(observe(planned.path), (held) => Effect.promise(() => Bun.write(`${planned.path}.backup`, held._tag === "Present" ? held.bytes : "")));\n      yield* reached("connect:asked");', suite: e2e, name: "holds a value" },
  { point: "4 content in the journal", file: configurator, old: 'yield* observedBy(id, journal.advance(id, "staged", askedVendor));\n      yield* reached("connect:asked");', put: 'yield* observedBy(id, journal.advance(id, "staged", JSON.stringify(yield* Effect.map(observe(planned.path), (held) => held._tag === "Present" ? new TextDecoder().decode(held.bytes) : ""))));\n      yield* reached("connect:asked");', suite: e2e, name: "holds a value" },
  { point: "5 variables missing", file: programs, old: "{ ...env, ...quiet }", put: "env", suite: e2e, name: "quiet variables" },
  { point: "5 Codex keeps its sign-in", file: programs, old: '[...signedOut, "app-server"]', put: '["app-server"]', suite: e2e, name: "without its sign-in" },
  { point: "6 no time limit", file: programs, old: "const timer = setTimeout(() => late.resolve(undefined), wait);", put: "const timer = setTimeout(() => late.resolve(undefined), wait + 20_000);", suite: e2e, name: "hangs ends" },
  { point: "6 only the program itself ends", file: programs, old: 'process.kill(-child.pid, "SIGKILL");', put: 'child.kill("SIGKILL");', suite: e2e, name: "hangs ends" },
  { point: "6 the file does not decide", file: configurator, old: "return { after, changed: [] };\n    });", put: "return { after: first, changed: [] };\n    });", suite: e2e, name: "fails after its write" },
  { point: "7 the caller stops the work", file: "packages/actions/registry.ts", old: "? request : admittedWrite(request);", put: "? request : request;", suite: unit, name: "caller goes away" },
  { point: "8 stopped write stays open", file: configurator, old: "if (operation.generation === askedVendor) return reconcileVendor(operation, client);", put: "if (operation.generation === askedVendor) return Effect.void;", suite: e2e, name: "stopped after" },
  { point: "8 stopped write not read from the file", file: configurator, old: "if (operation.generation === askedVendor) return reconcileVendor(operation, client);", put: "", suite: e2e, name: "stopped after" },
  { point: "9 values pass a shell", file: programs, old: "const child = Bun.spawn([program, ...args], { cwd: path.parse(program).root", put: 'const child = Bun.spawn(["sh", "-c", [program, ...args].join(" ")], { cwd: path.parse(program).root', suite: e2e, name: "quiet variables" },
  { point: "9 starts in the current folder", file: programs, old: "cwd: path.parse(program).root, ", put: "", suite: e2e, name: "quiet variables" },
  { point: "10 exact builds", file: layer, old: "Bun.semver.order(build, from) >= 0", put: "build === from", suite: e2e, name: "copies" },
  { point: "10 one passing copy is enough", file: layer, old: "found.every(Option.exists", put: "found.some(Option.exists", suite: e2e, name: "copies" },
  { point: "10 no command for an older Claude Code entry", file: configurator, old: ' || (client.writer === "commands" && isWritten(client, entry)));', put: ");", suite: e2e, name: "two commands" },
  { point: "11 the old receipt answers", file: configurator, old: "      const seen = yield* observedBy(id, look(client, target.path));\n      const owned", put: '      if (receipt?.state === "removed") return yield* settle(id, "removed", Effect.succeed({ state: "removed" as const, receipt: receipt.id, destination: target.path }));\n      const seen = yield* observedBy(id, look(client, target.path));\n      const owned', suite: e2e, name: "came back after" },
  { point: "12 only a receipt counts", file: configurator, old: "!registered && !isOwn(seen.entry) && !(receipt === undefined && isWritten(client, seen.entry))", put: "!registered", suite: e2e, name: "without a receipt" },
  { point: "12 any entry is removed", file: configurator, old: "!registered && !isOwn(seen.entry) && !(receipt === undefined && isWritten(client, seen.entry))", put: "false", suite: e2e, name: "without a receipt" },
  { point: "comment above the entry ignored", file: configurator, old: "seen.noted || !isBare", put: "!isBare", suite: e2e, name: "comment of another" },
  { point: "whole file removed by a vendor receipt", file: configurator, old: "journal.finish(id, connectedBy({ ...planned, id, fingerprint: after.fingerprint }))", put: 'journal.finish(id, { phase: "applied", outcome: "own_fingerprint", receipt: { ...planned, id, fingerprint: after.fingerprint, generation: after.generation, state: "applied" } })', suite: e2e, name: "entry alone" },
  { point: "another file is written", file: programs, old: "|| realOf(user.name.file) !== realOf(file)", put: "", suite: e2e, name: "works on another file" },
  { point: "access: the mark is not restored", file: profiles, old: "closedIn(state.profiles, (each) => each === id && isDisconnected(before, id))", put: "state.profiles", suite: store, name: "a connect that fails" },
  { point: "access: the same, seen by the caller", file: profiles, old: "closedIn(state.profiles, (each) => each === id && isDisconnected(before, id))", put: "state.profiles", suite: unit, name: "leaves the access of a disconnected assistant ended" },
  { point: "access: the record connected is not restored", file: profiles, old: "connected: withKey(state.connected, program, before.connected?.[program])", put: "connected: state.connected ?? {}", suite: store, name: "a connect that fails" },
  { point: "access: the open connection stays", file: profiles, old: "Effect.andThen(closed ? dropped(unionOf([program], holdersOf(opened, [id])), [id]) : Effect.void)", put: "Effect.andThen(Effect.void)", suite: store, name: "refuses the connection that got in" },
  { point: "access: a running step is not counted for the other programs", file: profiles, old: "dropped(unionOf([program], holdersOf(opened, [id])), [id])", put: "dropped([program], [id])", suite: store, name: "refuses the connection that got in" },
  { point: "access: an open profile is closed too", file: profiles, old: "const closed = !isOpen(before, id);", put: "const closed = true;", suite: store, name: "leaves a profile that was open" },
  { point: "access: a new profile leaves its session open", file: profiles, old: "?? { id, desktopControl: false, disconnected: true }", put: "?? { id, desktopControl: false }", suite: daemon, name: "gets into" },
  { point: "access: a session that got in stays", file: profiles, old: "closedIn(state.profiles, (each) => each === id && isDisconnected(before, id))", put: "state.profiles", suite: daemon, name: "gets into a disconnected profile" },
  { point: "access: open in the file before the success", file: profiles, old: "if (closed) onTrial.add(id);", put: "", suite: store, name: "stays closed in the file" },
  { point: "access: never saved as open", file: profiles, old: "onTrial.delete(id) ? commit(id, (state) => Effect.succeed([undefined, { ...state }] as const)) : Effect.void", put: "onTrial.delete(id) ? Effect.void : Effect.void", suite: store, name: "stays closed in the file" },
  { point: "access: a failed save leaves it open", file: profiles, old: "Effect.catch(() => SubscriptionRef.update(held, returned))", put: "Effect.catch(() => Effect.void)", suite: store, name: "cannot be saved any more" },
  { point: "access: two connects at once", file: profiles, old: "const oneConnect = Semaphore.makeUnsafe(1);", put: "const oneConnect = Semaphore.makeUnsafe(9);", suite: store, name: "two connects" },
  { point: "access: an unresolved connect opens", file: "apps/engine/src/actions.ts", old: '({ state }) => state !== "unresolved"', put: "() => true", suite: unit, name: "leaves the access of a disconnected assistant ended" },
  { point: "access: programs start before the question", file: "apps/engine/src/actions.ts", old: "                if (returning.length + back.unread.length > 0 && !others) return yield* Effect.fail(returningTo(back));\n                const result = yield* configurator.connect({ client: definition, profile: id, ready });\n", put: "                const result = yield* configurator.connect({ client: definition, profile: id, ready });\n                if (returning.length + back.unread.length > 0 && !others) return yield* Effect.fail(returningTo(back));\n", suite: unit, name: "before the caller agrees" },
  { point: "name: fixed", file: programs, old: "`ownmcp-own-test-${crypto.randomUUID()}`", put: '"ownmcp-own-test"', suite: daemon, name: "calls itself" },
  { point: "name: compared by its start", file: "apps/engine/src/daemon.ts", old: "Option.contains(name, ownTest)", put: 'Option.exists(name, (each) => each.startsWith("ownmcp-own-test"))', suite: daemon, name: "calls itself" },
  { point: "join: an added variable is foreign", file: configurator, old: '    if (isServed(seen.entry, wanted.launch)) return settle(id, "already_configured", Effect.succeed(configured));\n', put: "", suite: e2e, name: "gave a variable" },
  { point: "join: an entry with an added value is removed", file: configurator, old: "|| !isBare(client, seen.entry)", put: "", suite: e2e, name: "with a value that a person added" },
  { point: "join: an entry of another installation counts beside a receipt", file: configurator, old: "!(receipt === undefined && isWritten(client, seen.entry))", put: "!isWritten(client, seen.entry)", suite: e2e, name: "for another installation keeps its bytes" },
  { point: "question: the whole path is compared", file: configurator, old: "programIn(system, commandOf(seen.entry)) !== programIn(system, settings.command)", put: "commandOf(seen.entry) !== settings.command", suite: unit, name: "name the command|command alone" },
  { point: "question: every command counts", file: configurator, old: "|| programIn(system, commandOf(seen.entry)) !== programIn(system, settings.command)", put: "", suite: unit, name: "name another command" },
  { point: "end: not compared at all", file: profiles, old: "endsOf(id, program) === asked ? Effect.void :", put: "endsOf(id, program) >= asked ? Effect.void :", suite: unit, name: "an undo wins over" },
  { point: "end: compared outside of the permit", file: profiles, old: "oneEnding.withPermit(Effect.andThen(still, opening))", put: "Effect.andThen(still, oneEnding.withPermit(opening))", suite: store, name: "while an end is being saved" },
  { point: "end: state read after the wait", file: profiles, old: "const asked = endsOf(id, program);\n          const still = Effect.suspend(() => (endsOf(id, program) === asked ?", put: "let asked: number | undefined;\n          const still = Effect.suspend(() => (endsOf(id, program) === (asked ??= endsOf(id, program)) ?", suite: unit, name: "waits for another connect" },
  { point: "end: a waiting connect starts a program first", file: profiles, old: "              yield* still;\n", put: "", suite: unit, name: "waits for another connect" },
  { point: "end: the profile does not count", file: profiles, old: "counted([program, ...others], given)", put: "counted([program, ...others], [])", suite: store, name: "that was asked for before it" },
  { point: "end: the program does not count", file: profiles, old: "counted([program, ...others], given)", put: "counted([], given)", suite: store, name: "that was asked for before it" },
  { point: "end: a closed profile does not count", file: profiles, old: "unionOf(ended.profiles, connectedTo(state, program), named === undefined ? [] : [named])", put: "ended.profiles", suite: store, name: "that was asked for before it" },
  { point: "end: not compared again before the write", file: configurator, old: "Effect.andThen(Effect.tapError(tested(launch), () => ready), ready)", put: "Effect.tapError(tested(launch), () => ready)", suite: unit, name: "waits for its own test" },
  { point: "end: an entry that is there opens nothing", file: configurator, old: "(asked || state === \"unresolved\" ? Effect.void : ready)", put: "(state === state ? Effect.void : ready)", suite: unit },
  { point: "values: registered alone is enough", file: configurator, old: "seen.noted || !isBare(client, seen.entry)", put: "seen.noted || !(registered || isWritten(client, seen.entry))", suite: e2e, name: "keeps them at the undo" },
  { point: "values: only the present path counts", file: configurator, old: "seen.noted || !isBare(client, seen.entry)", put: "seen.noted || !isWritten(client, seen.entry)", suite: e2e, name: "from another folder" },
  { point: "toml: keys at the top not seen", file: document, old: "lines.some((line) => serversKey.test(line)) || ", put: "", suite: e2e, name: "could damage" },
  { point: "toml: a missing header not seen", file: document, old: " || (Object.keys(servers).length > 0 && !lines.some((line) => serversHeader.test(line)))", put: "", suite: e2e, name: "could damage" },
  { point: "toml: an inline own entry not seen", file: document, old: 'if (start === -1) return "inline";', put: 'if (start === -1) return "plain";', suite: e2e, name: "could damage" },
  { point: "toml: a table in the own entry not seen", file: document, old: "(isObject(entry) && Object.values(entry).some(isObject)) || ", put: "", suite: e2e, name: "could damage" },
  { point: "toml: a comment in the own entry not seen", file: document, old: ' || own.some((line) => line.includes("#"))', put: "", suite: e2e, name: "could damage" },
  { point: "toml: the form is not looked at", file: configurator, old: ' || formIn(after) !== "plain"', put: "", suite: e2e, name: "could damage" },
  { point: "closed file: written", file: configurator, old: " || !(yield* mayWrite(destination))", put: "", suite: e2e, name: "may not write" },
  { point: "closed file: removed whole", file: configurator, old: "(yield* mayWrite(target.path)) && ", put: "", suite: e2e, name: "may not write" },
  { point: "closed file: the file not looked at", file: "apps/engine/src/clients/files.ts", old: 'fs.closeSync(fs.openSync(file, "r+"));', put: "", suite: e2e, name: "may not write" },
  { point: "closed file: the folder not looked at", file: "apps/engine/src/clients/files.ts", old: "fs.accessSync(path.dirname(fs.realpathSync(file)), fs.constants.W_OK);", put: "", suite: e2e, name: "may not write" },
  { point: "step: the entry for an inline file", file: configurator, old: '(formIn(seen) === "inline" ? (writerOf(system, client) ?? client).commands : ', put: "(", suite: e2e, name: "could damage" },
  { point: "step: the command for every file", file: configurator, old: 'client.writer === "appServer" ? undefined : client.commands', put: "client.commands", suite: e2e, name: "could damage" },
  { point: "step: a whole entry for an inline one", file: configurator, old: 'form === "plain" && isBare', put: "isBare", suite: e2e, name: "after it was registered" },
  { point: "step: a registered entry loses its added values", file: configurator, old: ' && isBare(client, entry) && (fingerprint', put: " && (fingerprint", suite: e2e, name: "after it was registered" },
  { point: "own test: the end is not asked for", file: configurator, old: "Effect.tapError(tested(launch), () => ready)", put: "tested(launch)", suite: unit, name: "fails because of it" },
  { point: "undo: removes after the wait, as before", file: profiles, old: "return { ended, left: yield* leaving };\n          }),\n        );", put: "return { ended, left: undefined };\n          }),\n        );\n        yield* Effect.timeoutOption(quietOf(program), quietWithin);\n        Object.assign(result, { left: yield* leaving });", suite: unit, name: "waits for a running call" },
  { point: "undo: answers before the running call ends", file: profiles, old: "if (Option.isNone(yield* Effect.timeoutOption(quietOf(program), quietWithin)))", put: "if (quietWithin === quietWithin - 1)", suite: unit, name: "waits for a running call" },
  { point: "undo: a connect does not wait for the removal", file: profiles, old: "      removalOf(program).withPermit(\n        Effect.sync((): Trial => {", put: "      Semaphore.makeUnsafe(1).withPermit(\n        Effect.sync((): Trial => {", suite: unit, name: "comes while an undo takes" },
  { point: "ended connect: answers before the removal", file: profiles, old: "const removed = removalOf(program).withPermit(Effect.void);", put: "const removed = Effect.void;", suite: unit, name: "answers only once the undo" },
  { point: "ended connect: asked again after a write", file: configurator, old: "        asked = true;\n", put: "", suite: unit, name: "disconnected while the program writes" },
  { point: "ended: the others do not count", file: profiles, old: "counted([program, ...others], given)", put: "counted([program], given)", suite: store, name: "takes another assistant with it" },
  { point: "ended: the named profile does not count", file: profiles, old: "unionOf(ended.profiles, connectedTo(state, program), named === undefined ? [] : [named])", put: "unionOf(ended.profiles, connectedTo(state, program), named === undefined ? [] : [])", suite: store, name: "only the settings of the ended assistant" },
  { point: "unresolved: opens the profile", file: configurator, old: 'asked || state === "unresolved"', put: "asked", suite: e2e, name: "only reports a stopped one" },
  { point: "sentence: arguments", file: "packages/actions/reports.ts", old: 'key.endsWith(".args")', put: "false", suite: "./packages/actions/reports.test.ts", name: "value alone" },
  { point: "sentence: an unreadable file", file: "packages/actions/reports.ts", old: 'observed === "unreadable"', put: "false", suite: "./packages/actions/reports.test.ts", name: "cannot read any more" },
  { point: "undo: the step of an inline entry with variables", file: configurator, old: "removeStep(client, seen)), ...owned }));", put: "removeStep(client)), ...owned }));", suite: e2e, name: "stays at an undo" },
];

if (process.argv[2] === "check") {
  for (const { point, file, old } of faults) if (fs.readFileSync(file, "utf8").split(old).length !== 2) console.log(`STALE ${point}`);
  process.exit(0);
}

const only = process.argv[2];
let open = 0;
for (const { point, file, old, put, suite, name } of faults) {
  if (only !== undefined && !point.includes(only)) continue;
  const text = fs.readFileSync(file, "utf8");
  if (text.split(old).length !== 2) {
    console.log(`STALE ${point}: ${text.split(old).length - 1} places`);
    open += 1;
    continue;
  }
  fs.writeFileSync(file, text.replace(old, () => put));
  try {
    const child = Bun.spawnSync([process.execPath, "test", "--timeout", "60000", suite, ...(name === undefined ? [] : ["-t", name])], { stdout: "pipe", stderr: "pipe" });
    const output = (child.stdout.toString() + child.stderr.toString()).replace(/\u001b\[[0-9;]*m/gu, "");
    const red = [...new Set([...output.matchAll(/^\(fail\) (.*?)(?: \[[\d.]+ms\])?$/gmu)].map((match) => match[1] ?? ""))];
    if (red.length === 0) open += 1;
    console.log(`${red.length === 0 ? "GREEN" : "red"} ${point}: ${red.length} tests${red.length === 0 ? `\n${output.slice(-600)}` : `\n    ${red.slice(0, 4).join("\n    ")}`}`);
  } finally {
    fs.writeFileSync(file, text);
  }
}
console.log(`${open} faults stayed unseen`);
process.exit(open === 0 ? 0 : 1);
