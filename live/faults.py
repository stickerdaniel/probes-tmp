import subprocess,sys,re
root=sys.argv[1]
L='apps/engine/test/live-reads.ts'; F='apps/engine/test/live-folder.ts'; U='./apps/engine/test/live-reads.test.ts'; C='./apps/engine/test/fixture/live-reads.ts'; G='packages/browser/page.ts'
faults=[
('an eleventh read is taken',L,'reads.length > readsAtMost','reads.length > 99',U),
('a write is taken',L,'summary.success.effect === "write"','summary.success.effect === "none"',U),
('403 can be expected',L,'[401, 403, 429, 999]','[401, 429, 999]',U),
('the program runs in CI',L,'process.env["CI"] !== undefined','process.env["NO_CI"] !== undefined',U),
('the folder of the app is taken',F,'holds(installed, folder) || holds(folder, installed)','installed === folder',U),
('a repository is taken',F,'".git"','".hg"',U),
('a link hides the folder',F,'if (existsSync(at)) return realpathSync(at);','if (existsSync(at)) return at;',U),
('others can open the folder',F,'(mode & 0o077) === 0','mode > 0',U),
('a folder that was there is taken',F,'if (existsSync(folder) && !known) throw','if (existsSync(folder) && folder === "") throw',U),
('the rights of a foreign folder change',F,'if (existsSync(folder) && !known) throw','if (existsSync(folder) && !known && closedToOthers(folder)) throw',U),
('a value stands as a field name',L,'names.has(name) ? name : "<key>"','name',U),
('the pace forgets the details',L,'role.multiplicity : 0','1 : 0',U),
('no check before each request',L,'unpaused: Effect.andThen(open, request.unpaused ?? Effect.void)','unpaused: request.unpaused ?? Effect.void',U),
('an unexpected status is no stop',L,'else stop(`the site answered ${reply.status}`);','',U),
('a write is prepared',L,'prepare: () => paused','prepare: executor.prepare',U),
('a write leaves',L,'write: () => paused','write: executor.write',U),
('the text of an error is printed',L,'error instanceof Error ? error.name','error instanceof Error ? error.message',U),
('a browser folder may stay',F,'...foldersIn(folder).map((name) => `the browser folder ${name}`), ','',U),
('the page itself is not checked',L,'if (!loading && !isGood(status)) stop(','if (status === 1) stop(',U),
('the page itself is not checked in Chrome',L,'if (!loading && !isGood(status)) stop(','if (status === 1) stop(',C),
('a named status excuses another one',L,'if (also.includes(reply.status)) met = true;','if (also.length > 0) met = true;',U),
('the check after the sign-in is not guarded',L,'identify: (account, pause) => guarded(account, inner.identify(account, pause))','identify: inner.identify',U),
('the check after the sign-in forgets the wait of the site',L,'inner.identify(account, pause))','inner.identify(account))',U),
('an unreadable state of the page counts as good',L,'onNone: () => [true, true, 0] as const','onNone: () => [true, true, 200] as const',U),
('a refusal in the window is not seen',L,'            refuse(status.success);\n','',U),
('a page that closed unseen is no stop',L,'            if (!isSeen) stop("a page of the site closed before the program saw it");\n','',U),
('an empty page counts as seen',L,'isSeen ||= status.success > 0;','isSeen = true;',U),
('the watch waits for a lost answer',L,'contextId, returnByValue: true }, sessionId, lookWithin)','contextId, returnByValue: true }, sessionId)',U),
('a page that cannot be watched is no stop',L,'}).pipe(Effect.catch(() => unwatched));','}).pipe(Effect.ignore);',U),
('a page without an id is no stop',L,'onNone: () => unwatched,','onNone: () => Effect.void,',U),
('the look runs in the world of the page',L,'{ expression: pageState, contextId, returnByValue: true }','{ expression: pageState, returnByValue: true }',U),
('the misses never start again',L,'            misses = 0;\n','',U),
('no answer counts as a closed page',L,'onFailure: ({ _tag }) => _tag === "NoAnswer"','onFailure: () => false',U),
('a page that leaves at once is not heard',L,'      yield* chrome.call("Log.enable", {}, sessionId);\n','',C),
('a refused page in the log is no stop',L,'          refuse(refusedPage(event));\n','',U),
('the address of a refused page is printed',L,'          refuse(refusedPage(event));\n','          refuse(refusedPage(event));\n          if (Option.isSome(decodeFailed(event))) print(JSON.stringify(event));\n',C),
('a broken event leaves the watch blind',L,'Effect.catchDefect(listening, () => unwatched)','listening',U),
('each refused request ends the run',L,'/^[0-9A-F]{32}$/u.test(networkRequestId) ?','networkRequestId !== "" ?',U),
('each refused request ends the run in Chrome',L,'/^[0-9A-F]{32}$/u.test(networkRequestId) ?','networkRequestId !== "" ?',C),
('a refusal of another site is no stop',L,'if (Option.isNone(failed)) return undefined;','if (Option.isNone(failed) || !JSON.stringify(event).includes("//site.example")) return undefined;',U),
('a window that the site opens is no stop',L,'if (making === 0 && ','if (making < 0 && ',U),
('a window that the site opens is no stop in Chrome',L,'if (making === 0 && ','if (making < 0 && ',C),
('a window that the engine opens ends the run',L,'if (making === 0 && ','if (',U),
('the program does not know the windows of the engine',L,'                  made.add(targetId);\n','',U),
('a window beside a page of the engine is lost',L,'        making -= 1;\n        judge();\n','        making -= 1;\n',U),
('a page that did not open hides each later window',L,'Effect.acquireUseRelease(starts, () => known, () => ends)','Effect.andThen(starts, Effect.tap(known, () => ends))',U),
('a page from before the sign-in ends the run',L,'if (!isWatching || Option.isNone(page)) return;','if (Option.isNone(page)) return;',U),
('a page ahead of time ends the run',L,', subtype: Schema.optionalKey(Schema.Never)','',U),
('a worker ends the run',L,'type: Schema.Literal("page")','type: Schema.String',U),
('a page is made after a stop',L,'return Effect.andThen(open, Effect.acquireUseRelease(','return Effect.andThen(Effect.void, Effect.acquireUseRelease(',U),
('the run waits for the engine after a refusal',L,'return Promise.race([followed, watch.ended().then(() => undefined)]);','return followed.then((reply) => (watch.stopped() === undefined ? reply : undefined));',C),
('a watch that sees nothing goes on',L,'(misses += 1) > 20','(misses += 1) > 9999',U),
('the program hears what a person types',L,'      const look = Effect.gen(function* () {','      yield* Effect.ignore(chrome.call("Network.enable", {}, sessionId));\n      const look = Effect.gen(function* () {',C),
('a request leaves before the status is known',L,'!("contextId" in params) && (','(',U),
('an unknown command reaches Chrome',L,'if (method !== "Runtime.evaluate") return ','if (method === "") return ',U),
('a page that loads slowly ends the run',L,'  "Page.getNavigationHistory",\n','',U),
('a page is loaded after a stop',L,'() => unwatched), Effect.andThen(open, passed));','() => unwatched), passed);',U),
('a page that the engine has already is not heard',L,'Effect.catch(chrome.call("Log.enable", {}, sessionId), () => unwatched)','Effect.void',U),
('a page that cannot be heard goes on',L,'sessionId), () => unwatched), Effect','sessionId), () => Effect.void), Effect',U),
('the address of a refused page stands in the log of the engine',L,('          refuse(refusedPage(event));\n','`${engine.logs.join("\\n")}\\n`'),('          refuse(refusedPage(event));\n          if (Option.isSome(decodeFailed(event))) process.env["LAST"] = JSON.stringify(event);\n','`${engine.logs.join("\\n")}\\n${process.env["LAST"]}`'),C),
('the address is opened before the program hears',L,'{ ...params, url: emptyPage }','params',U),
('the address is opened before the program hears, in Chrome',L,'{ ...params, url: emptyPage }','params',C),
('the empty page counts in the history',L,'"javascript:void(0)"','"data:,"',C),
('a page that stays empty keeps the run waiting',L,'if (performance.now() - from > opensWithin)','if (performance.now() - from > opensWithin * 99)',U),
('a page that opened in time ends the run later',L,'            if (isSeen) from = performance.now();\n','',U),
('an empty page starts the time again',L,'if (isSeen) from =','from =',U),
('a slow answer ends the run',L,'status.failure._tag !== "NoAnswer" && ','',U),
('HOLDS: another wrapper around the request',G,'`"use strict"; (async (binding, request) =>','`"use strict"; void 0; (async (binding, request) =>',C),
('a page that does not open is loaded again',L,'Effect.tapError(work, ({ _tag }) => Effect.sync(() => stop(','Effect.tapError(work, ({ _tag }) => Effect.sync(() => void (',C),
('a named status excuses every error',L,'if (!watch.met()) watch','if (also.length === 0) watch',C),
('the reads follow each other fast',L,'Math.round(30_000 + random() * 60_000)','0',U),
('the run does not wait',L,'    if (previous !== undefined) await Promise.race([wait(restAfter(recipe, previous.tool)), watch.ended()]);\n','',C),
('the run waits on after a stop',L,'await Promise.race([wait(restAfter(recipe, previous.tool)), watch.ended()])','await wait(restAfter(recipe, previous.tool))',C),
('others can read the log',L,'join("\\n")}\\n`, { mode: 0o600 }','join("\\n")}\\n`, { mode: 0o644 }',C),
('a reply from the store is shown',L,' }, fresh: true });',' } });',C),
('a value of a later read is taken',L,'read < 1 || read > index','read < 1',U),
('a value of an earlier read is not sent',L,'...input, ...Object.fromEntries(taken.map(({ field, value }) => [field, value]))','...input',C),
('a text of an earlier read is not recognised',L,'!seen.has(held)) seen.set','seen.has(held)) seen.set',C),
('a taken value stands beside an error',L,'print(`  answer: ${answer.failure._tag}`);','print(`  answer: ${answer.failure._tag} ${JSON.stringify(taken)}`);',C),
('a taken value stands beside a result',L,'print("  answer: a result");','print(`  answer: a result${taken.map(({ value }) => ` ${JSON.stringify(value)}`).join("")}`);',C),
('a missing value is sent',L,'if (absent === undefined) {','if (absent === undefined || absent.read > 0) {',C),
('the engine does not hear the reply',L,'request.heard?.(reply) ?? Effect.void','Effect.void',U),
('a redirect is no stop',L,'Effect.tapError((failure) => Effect.sync(() => stop(','Effect.tapError((failure) => Effect.sync(() => void (',C),
('the run goes on after a stop',L,'if (reason !== undefined) {','if (reason === "") {',C),
('the data of the account stays',L,'await callAction(live.engine.target, "account delete-data", { account, classes: ["browser", "mirror"] });','',C),
('the keys of the folder stay',F,'await Effect.runPromise(Effect.forEach(keys, (ref) => keyring.remove(ref)));','',C),
('the program uses the keys of the app',F,'account: `${nameOf(readNote(folder))}${ref.account}`','account: ref.account',C),
('a foreign key is no reason to stop',F,'if (foreign.length > 0) throw','if (foreign.length > 99) throw',U),
('the keys are checked after the engine ran',L,'  keysToRemove(openFolder(given, seams.app));\n','',U),
('the sign-in has no date',L,'  noteSignIn(folder);\n','',C),
]
part,parts=map(int,sys.argv[2].split('/')); missed=0
for test in (U,C):
    r=subprocess.run(['bun','test','--timeout','300000',test],cwd=root,capture_output=True,text=True,errors='replace')
    if r.returncode: print('BROKEN without a fault: '+test+' '+(r.stdout+r.stderr)[-1500:]); sys.exit(1)
for name,file,old,new,test in faults[part::parts]:
    p=f'{root}/{file}'; s=open(p).read(); pairs=[(old,new)] if isinstance(old,str) else list(zip(old,new)); n=[s.count(o) for o,_ in pairs]
    if set(n)!={1}: print(f'BROKEN {name}: {n} places'); missed+=1; continue
    changed=s
    for o,w in pairs: changed=changed.replace(o,w)
    open(p,'w').write(changed)
    try:
        r=subprocess.run(['bun','test','--timeout','300000',test],cwd=root,capture_output=True,text=True,errors='replace'); out=r.stdout+r.stderr
        failed=sorted(set(x.split(' [')[0] for x in re.findall(r'^\(fail\) (.*)$',out,re.M)))
        holds=name.startswith('HOLDS'); right=(r.returncode==0)==holds
        print(('CAUGHT ' if right else 'MISSED ')+name+' | '+(' ; '.join(f[:120] for f in failed) or out[-300:].replace('\n',' ')),flush=True); missed+=not right
    finally: open(p,'w').write(s)
print('missed',missed)
