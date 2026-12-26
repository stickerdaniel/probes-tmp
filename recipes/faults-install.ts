import { type Fault, planted } from "./plant.ts";

const at = (name: string) => `apps/engine/src/${name}`;
const registry = at("registry.test.ts");
const table = at("registry-decision.test.ts");
const decision = at("registry-decision.ts");
const loop = at("registry.ts");
const changes = at("recipe-changes.ts");
const changesTest = at("recipe-changes.test.ts");
const fenceTest = "packages/mirror/fence.test.ts";
const fence = "packages/mirror/fence.ts";

const faults: ReadonlyArray<Fault> = [
  { name: "a failure lasts for the life of the engine", tests: [registry], edits: [[loop, "        yield* Queue.offer(asks, undefined);\n", ""]] },
  { name: "recipes load only after the shell answers", tests: [registry], edits: [[loop, "if (Result.isSuccess(integration)) recipes.install(site.id, integration.success);", "if (Result.isSuccess(integration)) recipes.ids();"]] },
  { name: "versions count before the withdrawal", tests: [table, registry], edits: [[decision, "installed.line < line || withdrawnBy({ withdrawn }, installed.entry) !== undefined ? undefined : installed", "installed.line < line ? undefined : installed"]] },
  { name: "active accounts alone count", tests: [registry], edits: [[loop, "row.held?._tag !== \"Erased\"", "row.held?._tag === \"Active\""]] },
  { name: "deleted accounts count", tests: [registry], edits: [[loop, " && row.held?._tag !== \"Erased\"", ""]] },
  { name: "no sign-in check after a withdrawal", tests: [table, registry], edits: [[decision, "return recognizes(candidate) ? { installs: \"offered\", needsNewerApp: false } : { needsNewerApp: true };", "return candidate.recipe === undefined ? { needsNewerApp: true } : { installs: \"offered\", needsNewerApp: false };"]] },
  { name: "the name check counts after a withdrawal", tests: [table, registry], edits: [[decision, "return recognizes(candidate) ? { installs: \"offered\", needsNewerApp: false } : { needsNewerApp: true };", "return recognizes(candidate) && (installed?.recipe === undefined || candidate.recipe === undefined || nameCheck(installed.recipe, candidate.recipe).length === 0) ? { installs: \"offered\", needsNewerApp: false } : { needsNewerApp: true };"]] },
  { name: "no name check", tests: [table], edits: [[decision, " && (former.recipe === undefined || nameCheck(former.recipe, candidate.recipe).length === 0)", ""]] },
  { name: "an older version is installed", tests: [table, registry], edits: [[decision, "  if (order < 0) return { ...kept, ignored: \"older\" };\n", ""]] },
  { name: "other bytes under the same version are installed", tests: [table], edits: [[decision, "  if (order === 0) return sameBytes(candidate.entry, former.entry) ? kept : { ...kept, ignored: \"other bytes\" };\n", ""]] },
  { name: "the line of a copy does not count at the start", tests: [registry], edits: [[loop, "!held.withdrawn && held.line >= Math.max(copy.line, line)", "!held.withdrawn"]] },
  { name: "the line of a copy does not count in the decision", tests: [table, registry], edits: [[decision, "installed.line < line || ", ""]] },
  { name: "each other line is a new one", tests: [registry], edits: [[loop, "if (state.line !== line || held.copy.line > line) return \"newerRegistry\";", ""]] },
  { name: "the new line holds for the whole copy", tests: [registry], edits: [[loop, "Math.max(copy.line, line), sites };\n        };", "Math.max(copy.line, line), sites: sites.map((site) => ({ ...site, held: { ...site.held, line } })) };\n        };"]] },
  { name: "a stored withdrawal is final", tests: [table, registry], edits: [[decision, "...(former.withdrawn ? { installs: \"installed\" } : {}), ", ""]] },
  { name: "a stored withdrawal is not read", tests: [registry], edits: [[loop, "!held.withdrawn && held.line >=", "held.line >="]] },
  { name: "the store comes before the switch", tests: [registry], edits: [[loop, "untilStored(\"\", stored(flagged)));\n        yield* off;", "Effect.andThen(untilStored(\"\", stored(flagged)), off));"], [loop, "          off,\n        );", "          Effect.void,\n        );"]] },
  { name: "a withdrawn recipe counts as missing", tests: [registry], edits: [[loop, " && !isOff(site.held.entry) &&", " &&"], [loop, "entry === undefined || !isOff(entry)", "true"], [loop, "          off,\n        );\n        yield* unmarked(renewed);", "          Effect.void,\n        );\n        yield* unmarked(renewed);\n        yield* off;"]] },
  { name: "a recipe runs before it is stored", tests: [registry], edits: [[loop, "          isStored = false;\n", "          held.copy = next;\n"], [loop, "              writeCopy(installation, next),", "              Effect.ignore(writeCopy(installation, next)),"]] },
  { name: "the hash of the file does not count", tests: [registry], edits: [[loop, " && createHash(\"sha256\").update(bytes).digest(\"hex\") === sha256", ""]] },
  { name: "the id of the entry is trusted", tests: [registry], edits: [[loop, "recipe.document.id === entry.id ?", "recipe.document.id !== \"\" ?"]] },
  { name: "the marks stay", tests: [registry], edits: [[loop, "if (renews) yield* unmarked(accounts);", ""], [loop, "renewed: renews ? accounts : []", "renewed: []"]] },
  { name: "the counted 401 stays", tests: [registry, "packages/core/account.test.ts"], edits: [["packages/core/account.ts", "moved({ ...account, ...noSigns }) : unchanged(account);\n  }\n};", "moved({ ...account, signedOut: false, checkpoint: false }) : unchanged(account);\n  }\n};"]] },
  { name: "the listed requests do not count for a repair", tests: [fenceTest, registry], edits: [[fence, "held === probe || sameId.includes(held)", "held === probe"]] },
  { name: "another id under a listed request is another person", tests: [fenceTest], edits: [[fence, "return probes.includes(person.scope.probe) ? \"other\" : \"incomparable\";", "return \"other\";"]] },
  { name: "a repair replaces the proof", tests: [fenceTest, registry], edits: [[fence, "if (saved !== undefined) yield* proven(account, scope.probe);", "if (saved !== undefined) yield* Effect.andThen(sql`DELETE FROM proof WHERE account = ${account}`, proven(account, scope.probe));"]] },
  { name: "a return adds no proof", tests: [fenceTest], edits: [[fence, "        yield* proven(account, scope.probe);\n        yield* sql`UPDATE candidate SET account = ${account}, number", "        yield* sql`UPDATE candidate SET account = ${account}, number"]] },
  { name: "an earlier store has no proofs", tests: [fenceTest], edits: [[fence, "Effect.asVoid(sql`INSERT INTO proof (account, probe) VALUES (${account}, ${probe})`) });\n  }),", "Effect.void });\n  }),"]] },
  { name: "the tool names are dropped at the start", tests: [registry], edits: [[loop, "tools: Object.entries(site.tools).map(([name, effect]): CurrentTool => ({ name, effect, integration: site.id }))", "tools: []"]] },
  { name: "the copy holds the tools of its version alone", tests: [registry], edits: [[loop, "{ ...site?.tools, ...Object.fromEntries(", "{ ...Object.fromEntries("]] },
  { name: "a recipe takes its place without the list of accounts", tests: [changesTest], edits: [[changes, "yield* accountsOf([integration])", "yield* Effect.orElseSucceed(accountsOf([integration]), () => [])"]] },
  { name: "a withdrawal before the install is overwritten", tests: [changesTest], edits: [[changes, "(withdrawnAt.get(next.recipe) ?? 0) < begun", "begun > 0"]] },
  { name: "sign-ins wait while the disk refuses", tests: [registry], edits: [[loop, "Effect.map(deciding(integration), (decision)", "Effect.map(Effect.retry(deciding(integration), storeEvery), (decision)"]] },
  { name: "the recipe changes under a running repair", tests: [registry], edits: [[at("connect.ts"), "if (running.length > 0) return", "if (running.length < 0) return"]] },
  { name: "a recipe is stored without a look at the newest list", tests: [registry], edits: [[loop, "withdrawn: isOff(bytes), entry: bytes", "withdrawn: false, entry: bytes"]] },
  { name: "doctor prints the name as it is", tests: [at("doctor-route.test.ts")], edits: [[at("doctor.ts"), "${oneLine(label, labelLength)}", "${label}"]] },
  { name: "a recipe takes a name of OwnMCP", tests: ["packages/format/document.test.ts"], edits: [["packages/format/document.ts", "tool.startsWith(reservedToolPrefix)", "tool === reservedToolPrefix"]] },
  { name: "a recipe of the registry takes a name of OwnMCP", tests: [registry], edits: [["packages/format/document.ts", "tool.startsWith(reservedToolPrefix)", "tool === reservedToolPrefix"]] },
  { name: "a request goes out before the endpoint", tests: [at("supervisor-channel.test.ts"), at("supervised.test.ts")], edits: [[at("supervised.ts"), "Effect.andThen(Deferred.await(announced), answered(call))", "answered(call)"]] },
  { name: "a refresh can interrupt between the write and its memory", tests: [registry], edits: [[loop, "          return Effect.uninterruptible(\n            Effect.andThen(\n              writeCopy", "          return Effect.interruptible(\n            Effect.andThen(\n              writeCopy"], [loop, "if (next === held.copy && isStored)", "if (next === held.copy)"]] },
  { name: "a write that failed counts as none", tests: [registry], edits: [[loop, "if (next === held.copy && isStored)", "if (next === held.copy)"]] },
  { name: "a withdrawal is stored after the running calls", tests: [registry], edits: [[loop, "        const storage = yield* FiberMap.run(settling, \"\", untilStored(\"\", stored(flagged)));\n        yield* off;", "        yield* off;\n        const storage = yield* FiberMap.run(settling, \"\", untilStored(\"\", stored(flagged)));"]] },
  { name: "a refusing disk has no name", tests: [registry], edits: [[loop, "lastFailure ?? ([...stopped.values()].some(isUnwritten) ? \"storage\" : undefined)", "lastFailure"]] },
  { name: "the status waits for the next refresh", tests: [registry], edits: [[loop, "        Effect.ensuring(SubscriptionRef.update(round, ({ count, checkedAt }) => roundOf(count, checkedAt))),\n", ""]] },
  { name: "an older app says that the recipe is removed", tests: [registry], edits: [[loop, "needsNewer(integration) ? outdated : errorIn", "errorIn"]] },
  { name: "a call says that the recipe is removed", tests: [registry], edits: [[at("dispatch.ts"), "recipes.missing(removed.integration)", "recipeRemoved"]] },
  { name: "the limits say that the recipe is removed", tests: [registry], edits: [[at("settings.ts"), "Effect.fail(recipes.missing(integration))", "Effect.fail(recipeRemoved)"]] },
  { name: "a refusing disk is a missing network", tests: [registry], edits: [[loop, "  if (failure === \"storage\") return unavailable(\"not_saved\");\n", ""]] },
  { name: "a repair does not ask why the recipe is missing", tests: [registry], edits: [[at("connect.ts"), "      if (Option.isNone(recipes.of(integration))) yield* registered.loaded(integration);\n      const recipe = yield* signedInWith(integration, \"/account\"", "      const recipe = yield* signedInWith(integration, \"/account\""]] },
  { name: "the mark of a former recipe that does not load stays", tests: [registry], edits: [[loop, "const renews = before === undefined || !sharesChrome(before, recipe);", "const renews = before !== undefined && !sharesChrome(before, recipe);"]] },
  { name: "a refresh hides that a withdrawal is not stored", tests: [registry], edits: [[loop, "Fiber.awaitAll([storage, ...fibers])", "Fiber.awaitAll(fibers)"]] },
  { name: "an integration that left the registry still needs a newer app", tests: [registry], edits: [[loop, ", ...waiting])]", "])]"]] },
  { name: "Connect waits for another check", tests: [registry], edits: [[loop, "Effect.raceFirst(refreshed, Effect.andThen(arrived, SubscriptionRef.get(round)))", "refreshed"]] },
  { name: "a recipe that never loaded counts as removed", tests: [registry], edits: [[loop, "(wasThere && error !== outdated)", "error !== outdated"]] },
  { name: "a repair that this app cannot use counts as removed", tests: [registry], edits: [[loop, "(wasThere && error !== outdated)", "wasThere"]] },
  { name: "a locked keyring is a full disk", tests: [registry], edits: [[loop, "({ _tag }: CatalogError) => _tag === \"NotSaved\" || _tag === \"StorageFull\"", "(_: CatalogError) => true"]] },
  { name: "a repair hides that the keyring is locked", tests: [registry], edits: [[loop, "  if (error !== undefined && !isUnwritten(error)) return isToolResultError(error) ? error : notLoaded;\n", ""]] },
  { name: "a repair after the unlock finds the register closed", tests: [registry], edits: [[loop, "Effect.andThen(stores.resume, fence.use((store) => store.identities))", "fence.use((store) => store.identities)"]] },
  { name: "an assistant reads the registry in the status", tests: [registry, at("faces.test.ts")], edits: [[at("status.ts"), "(yield* Principal)._tag === \"Owner\" ? yield* current : Option.none()", "yield* current"]] },
];

await planted(faults);
