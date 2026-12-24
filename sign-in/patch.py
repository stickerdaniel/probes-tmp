import sys,shutil,os
here=os.path.dirname(os.path.abspath(__file__)); at='apps/desktop/e2e/interface/'
def sub(p,pairs):
    s=open(p,encoding='utf-8',newline='').read()
    for a,b in pairs:
        assert s.count(a)==1,(p,a,s.count(a)); s=s.replace(a,b)
    open(p,'w',encoding='utf-8',newline='').write(s)
sub(at+'cases/connect.ts',[('test.skip(process.platform !== "linux", "The run opens windows of Chrome on a virtual screen.");\n\n','')])
sub(at+'chrome.mts',[
('import { Clock, Effect, Layer, Logger, ManagedRuntime } from "effect";','import { Clock, Effect, Layer, Logger, ManagedRuntime, Schema } from "effect";'),
('const clockAhead = () => {','const Targets = Schema.Struct({ targetInfos: Schema.Array(Schema.Struct({ targetId: Schema.String, type: Schema.String })) });\n\nconst clockAhead = () => {'),
('''  const newest = () => {
    const generation = watch.watched().at(-1);
    const page = generation?.made.find((made) => !generation.closed.includes(made));
    if (generation === undefined || page === undefined) throw new Error("No page of Chrome is open.");
    return { generation, page };
  };
''','''  type Generation = ReturnType<typeof watch.watched>[number];
  const openIn = async ({ chrome, made }: Generation, type?: string) => {
    const { targetInfos } = Schema.decodeUnknownSync(Targets)(await Effect.runPromise(chrome.call("Target.getTargets", { filter: [{}] })));
    return made.filter((id) => targetInfos.some((target) => target.targetId === id && (type === undefined || target.type === type)));
  };
  const newest = async (type?: string) => {
    const generation = watch.watched().at(-1);
    const page = generation === undefined ? undefined : (await openIn(generation, type)).at(-1);
    if (generation === undefined || page === undefined) throw new Error("No page of Chrome is open.");
    return { generation, page };
  };
  const onSite = async () => {
    for (const generation of watch.watched().filter(({ stopped }) => !stopped).toReversed())
      for (const page of await openIn(generation)) if ((await evaluateIn({ generation, page }, "location.origin")) === site.origin) return { generation, page };
    throw new Error("No page of Chrome is on the site.");
  };
  const signs = async (person: Person) => {
    const window = await newest("page");
    await settles(async () => (await evaluateIn(window, "location.origin")) === site.origin, "The page of the sign-in window");
    if (person !== "nobody") await evaluateIn(window, signedInAs(person));
    return window;
  };
  const closes = async (window: Awaited<ReturnType<typeof newest>>) => {
    const ended = async () => watch.watched().some(({ pid, stopped }) => pid === window.generation.pid && stopped) || !(await openIn(window.generation).catch((): string[] => [])).includes(window.page);
    for (let press = 0; press < 6 && !(await ended()); press++) {
      await closeByPerson(window.generation, window.page);
      await Bun.sleep(1_000);
    }
    if (!(await ended())) throw new Error("The sign-in window is still open.");
  };
'''),
('''    signsIn: async (person: Person) => {
      const window = newest();
      await settles(async () => (await evaluateIn(window, "location.origin")) === site.origin, "The page of the sign-in window");
      if (person !== "nobody") await evaluateIn(window, signedInAs(person));
      const ended = () => watch.watched().some(({ pid, stopped }) => pid === window.generation.pid && stopped);
      for (let press = 0; press < 6 && !ended(); press++) {
        await closeByPerson(window.generation, window.page);
        await Bun.sleep(1_000);
      }
    },
    signsOut: () => evaluateIn(newest(), `fetch''','''    signsIn: async (person: Person) => closes(await signs(person)),
    signs,
    closes: async () => closes(await newest("page")),
    signsOut: async () => evaluateIn(await onSite(), `fetch'''),
])
sub(at+'engine.mts',[('    if (line === "a minute later") site.pass(61);\n','    if (line === "a minute later") site.pass(61);\n    if (line === "signs a") await site.signs("a");\n    if (line === "closes") await site.closes();\n')])
sub(at+'fixture.ts',[
('    signsIn: (person: Person) => told(person),\n','    signsIn: (person: Person) => told(person),\n    tells: told,\n'),
('  readonly signsIn: (person: Person) => Promise<void>;\n','  readonly signsIn: (person: Person) => Promise<void>;\n  readonly tells: (line: string) => Promise<void>;\n'),
('        signsIn: (person) => running.signsIn(person),\n','        signsIn: (person) => running.signsIn(person),\n        tells: (line) => running.tells(line),\n'),
])
shutil.copy(here+'/cli.mts',at+'cli.mts'); shutil.copy(here+'/systems.ts',at+'cases/systems.ts')
