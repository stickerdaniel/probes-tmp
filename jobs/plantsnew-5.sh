cat > "$RUNNER_TEMP/faults.py" <<"PROBE"
import signal, subprocess, pathlib, re, sys, os
T=os.getcwd()
signal.signal(signal.SIGTERM, lambda *_: sys.exit(1))
B='packages/browser/authoring/'
P,R,S,L,X='proofs.ts','recorder.ts','scope.ts','reported.ts','tabs.ts'
C,O,G,M='compared.ts','posted.ts','letters.ts','marks.ts'
F={
 'a click that leaves the page keeps its bodies':(S,'    if (!successor) return close();\n','    if (!successor) return undefined;\n'),
 'a worker of the page before is held':(S,'    workers.clear();\n',''),
 'a session without a proof of its start counts as heard':(P,'!proof.hasStarted || !proof.hasEnded','!proof.hasEnded'),
 'a session that is silent at the end counts as heard':(P,'!proof.hasStarted || !proof.hasEnded','!proof.hasStarted'),
 'a session that left counts as heard':(P,' || proof.hasLeft || !isStill',' || !isStill'),
 'the last document is not compared':(P,' || !isStillThere(proof)',''),
 'a first answer after the start counts':(P,' || (hasBegun && !proof.wasPaused)',''),
 'a second document of a new frame is not counted':(P,'      proof.goesOn = false;\n',''),
 'a navigation that nobody ordered is not counted':(P,'if (!proof.goesOn) proof.hasLeft = true;','if (!proof.goesOn) proof.known = next.loaderId;'),
 'a frame of the page before counts':(P,'      else proof.isOfPageBefore = true;\n',''),
 'a navigation forgives a session that was never heard':(P,'if (proof.hasLeft && proof.hasStarted) proofs','if (proof.hasLeft) proofs'),
 'a navigation forgives an earlier tab':(P,'session === page || proof.isApart','session === page'),
 'a navigation forgives what is below an earlier tab':(P,'isApart: isApart || proofs.get(parent ?? "")?.isApart === true','isApart'),
 'a refusal at the start counts as a start':(P,'{ hasStarted: false, hasLeft: true }','{ hasStarted: true }'),
 'a worker that ran at its report may end':(P,' && proof.wasPaused && proof.hasStarted) proof.hasEnded',' && proof.hasStarted) proof.hasEnded'),
 'a worker that was never heard may end':(P,' && proof.wasPaused && proof.hasStarted) proof.hasEnded = true',' && proof.wasPaused) Object.assign(proof, { hasStarted: true, hasEnded: true })'),
 'a worker that crashed may end':(P,'isEnd && proof.frame','proof.frame'),
 'a frame may end':(P,'isEnd && proof.frame === undefined && ','isEnd && '),
 'what Chrome lists is not compared':(R,'missing = proofs.missing() + (Option.isSome(listed) ? ','missing = proofs.missing() + (Option.isSome(listed) ? 0 * '),
 'a list that never comes is no loss':(R,'counts: tabs.knows }) : 1)','counts: tabs.knows }) : 0)'),
 'a list that nobody can read is no loss':(L,'if (listed === undefined) return 1;','if (listed === undefined) return 0;'),
 'a tab that is counted already counts twice':(L,' || counts(targetId)',''),
 'a frame of another page in the list counts':(L,'      if (!isOwn(type, url, above)) continue;\n',''),
 'a shared worker in the list is not counted':(L,'type === "shared_worker" || Object','Object'),
 'a frame that ran before and is reported late is not counted':(R,'(other.wasPaused ? !answered.has(event.sessionId ?? "") : !proofs.isOfPageBefore(other.target))','other.wasPaused && !answered.has(event.sessionId ?? "")'),
 'a page rendered before anybody opens it is not counted':(P,' + prerendered.size',''),
 'a prerendered page counts for each of its states':(P,'({ pipelineId }) => prerendered.add(pipelineId)','({ pipelineId, status }) => prerendered.add(pipelineId + status)'),
 'a prerendered page of another tab counts':(P,'"Preload.prerenderStatusUpdated" && proofs.has(event.sessionId ?? "")','"Preload.prerenderStatusUpdated"'),
 'the running prerendered pages are not asked for':(R,'    yield* prerenders(session);\n',''),
 'a navigation forgives a service worker':(S,'isApart: targetInfo.type === "service_worker"','isApart: false'),
 'a service worker in the list is not counted':(L,'return origin !== undefined && origins.has(origin);','return false;'),
 'the service worker of an extension counts':(L,'web.test(url) ? URL.parse(url)?.origin : undefined','URL.parse(url)?.origin'),
 'the start does not wait for the sessions':(R,'proofs.awaits()','false'),
 'the page before a navigation keeps its bodies':(R,'observe === undefined || isBefore(hop)','observe === undefined'),
 'a silent session is waited for twice':(R,'silent.has(of) ? Duration.zero : lastAnswer','lastAnswer'),
 'a closed recording that keeps its content':(R,'missed > 0 ? undefined : yield* established','yield* established'),
 'a tab that the page opens is not counted':(X,'if (hasBegun && isOpened(info.targetId)) created += 1;',''),
 'a tab that the page asks for is not counted':(X,'asked += 1;','asked += 0;'),
 'a tab without an opener is not counted':(X,' || (event.method === "Page.frameRequestedNavigation" && Option.isSome(Requested(event.params)))',''),
 'a tab of another page counts':(X,'opener !== undefined && (opener === page || isOpened(opener))','opener !== undefined'),
 'a new shared worker is not counted':(X,'if (hasBegun) started += 1;',''),
 'a running shared worker is not heard':(X,'...[...shared].map((targetId) => ({ targetId, isTab: false }))',''),
 'a body that Chrome does not hand over is no loss':(R,'missing + posted.missing() + tabs','missing + tabs'),
 'a form without a body counts as missed':(O,'empty.has(request) || (isForgivable','(isForgivable'),
 'a body of the page before counts':(O,'[of, request].includes(document()) && ',''),
 'a form whose answer is no document counts':(O,'(failed.has(request) ? undisplayed : redirected).has(request)','!failed.has(request) && redirected.has(request)'),
 'a form replaced before its answer is no loss':(O,'(failed.has(request) ? undisplayed : redirected).has(request)','failed.has(request) || redirected.has(request)'),
 'a form that is sent on counts':(O,'(failed.has(request) ? undisplayed : redirected).has(request)','failed.has(request) && undisplayed.has(request)'),
 'a form is forgiven though the request after it is replaced':(O,'(failed.has(request) ? undisplayed : redirected).has(request)','redirected.has(request) || (failed.has(request) && undisplayed.has(request))'),
 'each answer before the failure forgives a form':(O,'if (isWithoutDocument(status)) undisplayed','undisplayed'),
 'an empty answer does not forgive a form':(O,'if (isWithoutDocument(status)) undisplayed.add(requestId);',''),
 'a download does not forgive its form':(O,'if (answer?.url === withoutFragment(url)) undisplayed.add(answer.request);',''),
 'a download of another address forgives a form':(O,'if (answer?.url === withoutFragment(url))','if (answer !== undefined)'),
 'a download in another frame forgives a form':(O,'const answer = answers.get(frameId);','const answer = answers.get(frameId) ?? [...answers.values()].at(-1);'),
 'the fragment of a download hides its form':(O,'answer?.url === withoutFragment(url)','answer?.url === url'),
 'an earlier answer in the frame stays after a new page':(O,'answers.delete(frame.id)','undefined'),
 'the first answer of a frame stays':(O,'            answers.set(frameId, {','            if (!answers.has(frameId)) answers.set(frameId, {'),
 'an upload of a script is forgiven':(O,'loaderId === request && isUpload(','isUpload('),
 'a form without a file is forgiven':(O,' && isUpload(sent.request.headers)',''),
 'a failed form is asked for again and again':(O,'empty.has(request) || failed.has(request)','empty.has(request)'),
 'a form that is sent on is asked for again and again':(O,' || redirected.has(request);',';'),
 'a redirect that keeps the body forgives it':(O,'hasPostData: Schema.optionalKey(Schema.Literal(false))','hasPostData: Schema.optionalKey(Schema.Boolean)'),
 'a body is asked for though its process is gone':(R,'whileThere(of ?? session, generation.call("Network.getRequestPostData", { requestId }, of))','generation.call("Network.getRequestPostData", { requestId }, of)'),
 'a body whose process is gone is forgiven':(O,'Effect.catchTag("Refused", () => Effect.sync(','Effect.catchIf(isAbsent, () => Effect.sync('),
 'the parts of a random name are not looked at':(M,'run.split(/[_-]+/u).some((part) => isScattered(part.replace(/\\d+/gu, "")))','isScattered(run.replace(/\\d+/gu, ""))'),
 'a random name is judged by its run alone':(M,' || isTangled(word))',')'),
 'the mark covers one part of a random value':(M,'(isBroken ? !readable.test(run) : opaque.length > 1 && isMixed(run))','(opaque.length > 1 && isMixed(run))'),
 'the mark covers the words before a random value':(M,'isBroken ? !readable.test(run) :','isBroken ? true :'),
 'small letters beside a random value stay':(M,'isOpaque(run) || (isBroken','(isBroken'),
 'small letters beside a random value hide its form':(M,'isTangled(spanOf(segments.filter(({ 0: run }) => !readable.test(run))).text)','isTangled(spanOf(segments.filter(({ 0: run }) => isOpaque(run) || !readable.test(run))).text)'),
 'the process of a far frame is not asked':(O,'own === undefined || own === event.sessionId','true'),
 'a socket message without its bytes is no loss':(O,'if (Option.isSome(Unshown(event.params))) missing.add({ document: document() });',''),
 'an empty message in words counts as missed':(O,'opcode: Schema.Literal(2)','opcode: Schema.Number'),
 'only the start of a large body is learnt':(O,'\\n${text.slice(-learntAtEachEnd)}',''),
 'only the end of a large body is learnt':(O,'${text.slice(0, learntAtEachEnd)}\\n',''),
 'a form is asked for two seconds':(O,'schedule: untilCommitted, while','schedule: untilCommitted, times: 40, while'),
 'a large body takes the room of the recording':(C,'posted: (text) => named(text, usedFrom)','posted: (text) => Effect.andThen(Effect.sync(() => written(text.padEnd(9000000))), named(text, usedFrom))'),
 'each body that Chrome refuses counts as empty':(O,'value.trim() === "0"','true'),
 'a value in parts is judged part by part':(M,'opaque.length === 0 && isTangled(whole)','false'),
 'a change at the end of a part counts like one inside':(G,'turnsIn(word) - parts.length + 1','turnsIn(word)'),
 'a value in parts needs fewer changes':(G,'const charactersPerTurn = 4;','const charactersPerTurn = 2;'),
 'a body is not asked for':(R,'const read = scope.hears(event) ? posted.see(event) : undefined;','const read = undefined;'),
 'a body in Base64 is not decoded':(O,'base64Encoded ? Buffer.from(postData, "base64").toString() : postData','postData'),
 'an answer that nobody can read is no loss':(O,'      Effect.flatMap(Answer),\n','      Effect.flatMap((answer) => Effect.orElseSucceed(Answer(answer), () => ({ postData: "" }))),\n'),
 'the body of a form is asked for once':(O,'isAbsent(failure) && !isLast','false'),
 'the address of a download is not learnt':(C,'      case "Page.downloadWillBegin":\n',''),
 'a socket message in bytes is not read':(C,'Schema.Literals([1, 2])','Schema.Literals([1])'),
 'the bytes of a socket message stay encoded':(C,'opcode === 2 ? Buffer.from(payloadData, "base64").toString() : payloadData','payloadData'),
 'a basic scheme is not opened':(C,'if (!/^basic\\s/iu.test(value)) continue;','continue;'),
 'the user of a basic scheme is not learnt':(C,'[pair.slice(0, Math.max(at, 0)), pair.slice(at + 1)]','[pair.slice(at + 1)]'),
 'the worker of the page before counts again':(P,'if (proof.target !== undefined) targetsBefore.add(proof.target);',''),
 'each running worker counts as one of the page before':(P,'isOfPageBefore: (target) => targetsBefore.has(target)','isOfPageBefore: () => targetsBefore.size > 0'),
 'the form that opened the page is no loss':(O,'[of, request].includes(document())','of === document()'),
 'letters in groups stay':(G,'isGrouped(parts) || ',''),
 'groups of several lengths count as groups':(G,' && part.length === parts[0]?.length',''),
 'the pairs of the groups are not looked at':(G,' && usualIn(parts) < usual',''),
 'a random name stays':(M,' || isRandomName(run, word)',''),
 'a random name of a program size is marked':(M,'const randomNameFloor = 20;','const randomNameFloor = 16;'),
 'random letters stay':(M,'const isOpaque = (run: string) => isScattered(run.replace(/\\d+/gu, "")) || ','const isOpaque = (run: string) => '),
 'random letters without a digit stay':(M,' || isScattered(run))) return [];',')) return [];'),
 'letters that turn between large and small stay':(G,'run.length < lettersPerTurn * turnsIn(run) || ',''),
 'pairs of letters are not looked at':(G,' || usualIn([run]) < usual',''),
 'a change to a capital letter counts as an unusual pair':(G,'if (/[a-z]/u.test(first) && /[A-Z]/u.test(second)) continue;',''),
}
bad=0
part,of=map(int,(sys.argv[1] if len(sys.argv)>1 else '1/1').split('/'))
def failing():
    o=subprocess.run(['bun','test','--timeout','30000','./packages/browser/authoring/recorder.test.ts','./packages/browser/authoring/letters.test.ts','./packages/browser/authoring/marks.test.ts'],cwd=T,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,stdin=subprocess.DEVNULL).stdout
    ran=re.search(r'^Ran (\d+) tests',o,re.M)
    if not ran: print(o[-1500:],flush=True)
    return list(dict.fromkeys(re.findall(r'^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$',o,re.M))), int(ran[1]) if ran else 0
if '--check' not in sys.argv:
    before,rows=failing()
    print('BEFORE',rows,'rows,',len(before),'red without a fault',before[:3],flush=True)
    if before or not rows: sys.exit(2)
for k,(n,(f,a,b)) in enumerate(F.items()):
    if k%of!=part-1: continue
    p=pathlib.Path(T,B,f); s=p.read_text()
    if s.count(a)!=1: print('ODD',n,s.count(a),flush=True); bad+=1; continue
    if not re.search(os.environ.get('ONLY','.'),n): continue
    if '--check' in sys.argv: continue
    try:
        p.write_text(s.replace(a,b))
        x,ran=failing()
    finally: p.write_text(s)
    bad+=not x or not ran
    print(('RED  ' if ran else 'BROKEN') if x or not ran else 'GREEN',n,'|',len(x),'of',ran,'|',(x or [''])[0][-150:],flush=True)
sys.exit(bad>0)
PROBE
python3 -I "$RUNNER_TEMP/faults.py" 5/6
