import subprocess, re, sys
P='apps/engine/src/platform.ts'; C='apps/engine/src/dispatch.ts'; S='apps/engine/src/settings.ts'; M='apps/engine/src/daemon.ts'; J='packages/core/journal.ts'; T='packages/mirror/store.ts'; R='packages/actions/reports.ts'
near='./apps/engine/src/'
j='./packages/core/journal.test.ts'
faults=[
 ('the settings do not say that they are missing',C,'error._tag === "StoreMissing" ? { missing: true } : {}','{}','missing-store'),
 ('the look for free space creates a store',P,'=== "Ready") yield* reopened;','=== "Ready") yield* ensure;','missing-store full-disk'),
 ('a deletion creates the other stores',P,'Effect.flatMap(registerAlone, (state) => deleting(','Effect.flatMap(alone(Effect.succeed), (state) => deleting(','missing-store account-delete-repair'),
 ('a missing file counts as a first start',P,'(Exit.isSuccess(exit) || (yield* inUse) ?','(Exit.isSuccess(exit) ?','missing-store'),
 ('a deleted account does not count',P,'onSuccess: (rows) => rows.length > 0','onSuccess: () => false','missing-store'),
 ('a renewal in a running engine',P,'if (found.restartFirst) return','if (found.restartFirst && file === "") return','missing-store'),
 ('the shown limit is not used up',J,'class: yield* withHold(counted.class, budget.classWindow(now), now), ','',j+' missing-store'),
 ('the shown day is not used up',J,', day: yield* withHold(counted.day, budget.dayWindow(now), now) }',' }',j+' missing-store'),
 ('no reason beside a used-up limit',S,'balance.renewedUntil !== undefined ? { spentReason: "journal_renewed" as const } : ','','missing-store settings-actions'),
 ('no first hour',J,'return now < held ? held : undefined;','return undefined;',j),
 ('the renewal is not marked',M,'created(journalKind, { prepared: markRenewed })','created(journalKind, {})','missing-store'),
 ('the migration of the renewal comes before the one of the counters',J,'"9_renewal"','"8_renewal"',j),
 ('the log of the lost store stays beside the new one',T,'renameSync(storeFiles(file).wal, keptLog);\n          removed(sidesOf(file));\n          renameSync(partial, file);','renameSync(partial, file);\n          if (keptLog !== undefined && existsSync(storeFiles(file).wal)) renameSync(storeFiles(file).wal, keptLog);','./packages/mirror/store.test.ts'),
 ('a stored answer from before the renewal counts',J,'COALESCE(fence.epoch, (SELECT at FROM renewal), 0) AS epoch','COALESCE(fence.epoch, 0) AS epoch',j+' missing-store'),
 ('a waiting step asks for the register to open whole',P,'openRegister: Effect.asVoid(registerAlone)','openRegister: Effect.void','missing-store account-delete-repair'),
]
def red_of(tests):
  run=subprocess.run(['bun','test','--timeout','20000',*[t if t.startswith('./') else near+t+'.test.ts' for t in tests.split()]],capture_output=True,text=True)
  out=run.stdout+run.stderr
  ran=re.findall(r'^ *(\d+) pass$',out,re.M)
  return sorted(set(re.sub(r' \[[\d.]+ms\]$','',l) for l in out.splitlines() if l.startswith('(fail)'))), int(ran[-1]) if ran else 0
base,passed=red_of('missing-store storage-actions settings-actions full-disk account-turns account-delete-repair ./packages/core/journal.test.ts ./packages/mirror/store.test.ts ./packages/actions ./packages/contracts')
print('FAULT none ->',len(base),'red,',passed,'pass:',' || '.join(r[7:160] for r in base),flush=True)
if base or not passed: sys.exit('The tests are red without a fault, so no fault is proven.')
missed=[]
shard,shards=(int(v) for v in sys.argv[1:3])
for name,file,old,new,tests in faults[shard::shards]:
  s=open(file).read()
  if s.count(old)!=1: print('FAULT',name,'NOT PLANTED',s.count(old)); missed.append(name); continue
  open(file,'w').write(s.replace(old,new))
  red,_=red_of(tests)
  print('FAULT',name,'->',len(red),'red:',' || '.join(r[7:160] for r in red),flush=True)
  if not red: missed.append(name)
  open(file,'w').write(s)
if missed: sys.exit('Not seen: '+', '.join(missed))
