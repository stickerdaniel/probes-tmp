import sys
E='packages/mirror/erase.ts'; D='apps/engine/src/account-data.ts'; S='apps/engine/src/daemon.ts'
faults={
 'key-stays-unsaid':[(E,'onFailure: () => new ClassHeld({ cause: "locked" }) });','onFailure: () => new ClassHeld({ cause: "locked" }) }).pipe(Effect.orElseSucceed(() => 0));')],
 'key-never-removed':[(E,'Effect.forEach(generations, (generation) => Effect.result(removedKey(scope.account, generation)))','Effect.forEach([], (generation: string) => Effect.result(removedKey(scope.account, generation)))')],
 'no-retry-after-a-start':[(D,'Effect.andThen(Effect.andThen(opening, held.open), Effect.forever(round))','Effect.andThen(opening, Effect.forever(round))'),(S,'for (const account of yield* fence.erasures) yield* Effect.exit(finish(account));','yield* Effect.exit(Effect.andThen(fence.erasures, finish("")));')],
}
for f,a,b in faults[sys.argv[1]]:
    s=open(f,encoding='utf-8',newline='').read(); assert s.count(a)==1,(f,s.count(a)); open(f,'w',encoding='utf-8',newline='').write(s.replace(a,b))
