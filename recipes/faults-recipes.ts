import { type Fault, planted } from "./plant.ts";

const at = (name: string) => `apps/engine/src/${name}`;
const changes = at("recipe-changes.test.ts");
const dispatch = at("dispatch.test.ts");
const connect = at("connect.test.ts");
const signedOut = at("signed-out.test.ts");

const faults: ReadonlyArray<Fault> = [
  { name: "a call takes the limits of the current recipe", tests: [changes, dispatch], edits: [[at("dispatch.ts"), "Effect.flatMap(called, ({ document }) => stores.snapshot(account, document.limits))", "Effect.flatMap(source.current, (rows) => stores.snapshot(account, Option.getOrThrow(recipes.of(rows.find((row) => row.account === account)?.integration ?? \"\")).document.limits))"]] },
  { name: "a stored class that is gone is looked up", tests: [changes], edits: [["packages/core/journal.ts", "if (![row, ...roles].every(declared)) return yield* new LimitsGone({ claim });", ""]] },
  { name: "the class of the write alone counts", tests: [changes], edits: [["packages/core/journal.ts", "[row, ...roles].every(declared)", "declared(row)"]] },
  { name: "a withdrawal counts at admission alone", tests: [dispatch], edits: [["packages/core/dispatcher.ts", "over: Effect.andThen(unmarked, Effect.catchTag(", "over: Effect.andThen(Effect.void, Effect.catchTag("]] },
  { name: "a withdrawal asks only whether the tool exists", tests: [dispatch], edits: [[at("dispatch.ts"), "recipes.isWithdrawn(recipe) ? Effect.fail(new RecipeWithdrawn({ account })) : Effect.void", "recipes.ids().length === 0 ? Effect.fail(new RecipeWithdrawn({ account })) : Effect.void"]] },
  { name: "a read that was out returns its result", tests: [changes], edits: [[at("dispatch.ts"), "() => !reads || !recipes.isWithdrawn(recipe),", "() => true,"]] },
  { name: "a withdrawn recipe names a missing right", tests: [dispatch], edits: [[at("dispatch.ts"), " || (ran !== undefined && recipes.isWithdrawn(ran))", ""], [at("dispatch.ts"), "Option.isNone(installed.integrationOf(integration))", "false"]] },
  { name: "a stopped write counts as unclear", tests: [dispatch], edits: [["packages/core/dispatcher.ts", " || _tag === \"RecipeWithdrawn\" || _tag === \"CoolingDown\"", " || _tag === \"CoolingDown\""]] },
  { name: "a withdrawn recipe loses its tool names", tests: [changes], edits: [[at("recipes.ts"), "if (recipes.includes(recipe)) installed.delete(integration);", "if (recipes.includes(recipe) && installed.delete(integration)) known.delete(integration);"]] },
  { name: "a Save opens a tool that nobody could see", tests: [changes], edits: [[at("profiles.ts"), ", lateIn(unseen, resource))", ")"]] },
  { name: "the tool names of the installed recipe alone count", tests: [changes], edits: [[at("recipes.ts"), "tools: joined(known.get(integration)?.tools ?? [], toolsOf(integration, next.recipe))", "tools: toolsOf(integration, next.recipe)"]] },
  { name: "a recipe that returns stays withdrawn", tests: [changes], edits: [[at("recipes.ts"), "      withdrawn.delete(next.recipe);\n", ""]] },
  { name: "tools are compared by name alone", tests: [changes], edits: [[at("engine.ts"), "added.get(definition.name) !== recipe", "!added.has(definition.name)"]] },
  { name: "the tool list ignores a new recipe", tests: [changes], edits: [[at("engine.ts"), "Stream.merge((yield* AccountSource).changes, (yield* Recipes).changes)", "(yield* AccountSource).changes"]] },
  { name: "each change renews the Chrome", tests: [changes], edits: [[at("recipe-changes.ts"), "yield* leases.renew(kept ? [] : yield* accountsOf([integration])", "yield* leases.renew(yield* accountsOf([integration])"]] },
  { name: "no change renews the Chrome", tests: [changes], edits: [[at("recipe-changes.ts"), "yield* leases.renew(kept ? [] : yield* accountsOf([integration])", "yield* leases.renew([]"]] },
  { name: "the request alone renews the Chrome", tests: [changes, signedOut], edits: [[at("chrome-parts.ts"), "({ auth: recipe.document.auth, probes:", "({ probes:"]] },
  { name: "a marker of the old Chrome counts", tests: [signedOut], edits: [[at("witness.ts"), "isJudge(row.integration) ? apply(", "true ? apply("]] },
  { name: "a recipe changes under a sign-in", tests: [connect], edits: [[at("connect.ts"), "if (running.length > 0) return Effect.andThen(closed(running), entered);", ""]] },
  { name: "a sign-in begins during a change", tests: [connect], edits: [[at("connect.ts"), "!changing.has(integration) && Option.contains(", "Option.contains("], [at("connect.ts"), "return change === undefined ? Effect.void :", "return change !== undefined || change === undefined ? Effect.void :"]] },
  { name: "a withdrawal waits for the sign-in", tests: [connect], edits: [[at("recipe-changes.ts"), "              yield* connects.removed;\n", ""]] },
  { name: "Connect takes a withdrawn recipe for an unknown site", tests: [connect], edits: [[at("connect.ts"), "Option.isSome(recipes.known(integration)) ? recipeRemoved : missing", "missing"]] },
];

await planted(faults);
