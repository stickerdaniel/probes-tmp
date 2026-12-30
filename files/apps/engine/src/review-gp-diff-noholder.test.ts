import { mock } from "bun:test";
import path from "node:path";
import * as mutant from "./review-gp-gate-noholder-loud.ts";

mock.module(path.join(import.meta.dir, "gate.ts"), () => ({ ...mutant }));

await import("./gate.test.ts");
await import("./policy.test.ts");
await import("../test/tailscale-route/registrations.test.ts");
await import("../test/tailscale-route/served.test.ts");
await import("../test/tailscale-route/served-edges.test.ts");
