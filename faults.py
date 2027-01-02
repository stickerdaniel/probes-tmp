S='apps/engine/src/step-command.ts'
C='packages/actions/cli.ts'
F={
 'the way is dropped':(S,'      if (way !== undefined) {','      if (way === "") {'),
 'a way without a step is a plain call':(S,'return yield* Effect.fail(withoutStep);','return yield* call(name, input);'),
 'a present request picks a way':(S,'input.form !== "follow" || input.step === undefined) return yield* Effect.fail(withoutStep)','input.step === undefined) return yield* Effect.fail(withoutStep)'),
 'the id goes to another step':(S,'{ attempt: input.attempt, step: input.step, way }','{ attempt: input.attempt, step: way, way }'),
 'a way beside a secret is taken':(C,'return Option.isSome(words[wayWord] ?? Option.none()) ? misused(besideWay) : Effect.void;','return Effect.void;'),
 'the command line does not know the flag':(C,'takesStepFlags(rpc) ? { [wayWord]: wayFlag } : {}','takesStepFlags(rpc) ? { way2: wayFlag } : {}'),
}
