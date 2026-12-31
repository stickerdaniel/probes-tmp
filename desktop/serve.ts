import { Effect } from "effect";
import { fixedPorts } from "./ports.ts";
import { make } from "./site.ts";

await Effect.runPromise(Effect.scoped(Effect.andThen(make({ ports: fixedPorts }), Effect.never)));
