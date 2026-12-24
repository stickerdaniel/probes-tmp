import sys
p="apps/engine/test/live-reads.ts"; s=open(p).read()
a="          const status = yield* Effect.option(look);\n"
assert s.count(a)==1
s=s.replace(a,'''          const at = performance.now();
          const tried = yield* Effect.exit(look);
          console.error(`LOOK ${targetId.slice(0, 4)} ${Math.round(at)} +${Math.round(performance.now() - at)} ${tried._tag === "Success" ? tried.value : JSON.stringify(tried.cause).slice(0, 220)}`);
          const status = tried._tag === "Success" ? Option.some(tried.value) : Option.none<number>();
''')
a="          } else if (!(yield* isOpen)) {\n            return;"
assert s.count(a)==1
s=s.replace(a,'''          } else if (!(yield* isOpen)) {
            console.error(`LOOK ${targetId.slice(0, 4)} ${Math.round(performance.now())} gone`);
            return;''')
open(p,"w").write(s)
p="apps/engine/test/fixture/live-reads.ts"; s=open(p).read()
a='    await evaluateIn(at, typesPassword);\n'
assert s.count(a)==1
s=s.replace(a,'    console.error(`PERSON sees ${at.page.slice(0, 4)} ${Math.round(performance.now())}`);\n'+a)
a='    for (let press = 0; press < 6'
assert s.count(a)==1
s=s.replace(a,'    console.error(`PERSON is in ${Math.round(performance.now())}`);\n'+a)
open(p,"w").write(s)
