cat > /tmp/eight.py <<"PY"
import subprocess,re
D='packages/core/dispatcher.ts'; J='packages/core/journal.ts'
F=[
('1 mark of the account ignored',D,'Effect.andThen(unmarked, Effect.result(handed(notAfter)))','Effect.result(handed(notAfter))'),
('2 rights before the send in place of those after it',D,'verified(action.tool, "write", session.afterSend)','verified(action.tool, "write")'),
('3 no real deadline',D,'provideService(send(notAfter), Admitted','provideService(send(0), Admitted'),
('4 wrong claim in Admitted',D,'Admitted, { claim: id, account }','Admitted, { claim: action.session, account }'),
('5 cut before the send reads uncertain',D,'started ? { outcome: "maybe_committed" } : neverSent','({ outcome: "maybe_committed" } as const)'),
('6 no wait for a lock at the outcome',D,'whileLocked(journal.settle(id, settlement, "outcomeUnknown"))','journal.settle(id, settlement, "outcomeUnknown")'),
('7 another scope ends a capture',J,"AND session IN (SELECT id FROM author_session WHERE account = ${account} AND scope = ${scope})","AND session IN (SELECT id FROM author_session WHERE account = ${account} OR scope = ${scope} AND 0)"),
('8 no origin stored',J,"${repeatOf ?? null}, ${origin}, '', ''","${repeatOf ?? null}, '', '', ''"),
]
bad=0
def run():
    r=subprocess.run(['bun','test','--timeout','120000','./packages/core/dispatcher.test.ts','-t','the author chain'],capture_output=True,text=True)
    return r.returncode,re.sub(r'\x1b\[[0-9;]*m','',r.stdout+r.stderr)
c,o=run(); print('== no fault: exit',c); print('\n'.join(o.splitlines()[-6:])); bad+=c!=0
for n,p,a,b in F:
    s=open(p).read()
    if s.count(a)!=1: print('==',n,': place found',s.count(a),'times'); bad+=1; continue
    open(p,'w').write(s.replace(a,b)); c,o=run(); open(p,'w').write(s)
    print('== fault',n,': exit',c); bad+=c==0
    for l in o.splitlines():
        if re.match(r'^(\(fail\)|error:|[-+] )',l): print('   ',l[:230])
raise SystemExit(1 if bad else 0)
PY
python3 -I /tmp/eight.py
