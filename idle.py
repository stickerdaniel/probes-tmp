import contextlib, faulthandler, json, os, subprocess as sp, sys, time
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from bench import bins,Client,connection,daemon,home,mac,now,order,record,root,win

def snapshot(pid):
 if mac:
  s=json.loads(sp.check_output([bins/'usage',str(pid)]));return dict(t=now()/1e9,cpu_s=s['cpu_ns']/1e9,footprint_bytes=s['physical'],interrupt=s['interrupt'],package_idle=s['pkg_idle'])
 if win:
  s=json.loads(sp.check_output(['powershell','-NoProfile','-NonInteractive','-File',root/'windows-snapshot.ps1',str(pid)],timeout=22));
  instances={}
  for sample in s.pop('samples'):
   inst,field=sample['Path'].lower().rsplit(chr(92),1);instances.setdefault(inst,{})[field]=sample['RawValue']
  proc=[v for v in instances.values() if v.get('id process')==pid and 'working set - private' in v];assert len(proc)==1 and proc[0]['working set - private']>0
  threads={str(v['id thread']):v['context switches/sec'] for v in instances.values() if v.get('id process')==pid and 'id thread' in v};assert threads
  return dict(t=s['ticks']/s['frequency'],counter_api='Get-Counter',private_working_set_bytes=proc[0]['working set - private'],switches=threads,**s)
 p=Path('/proc')/str(pid);sw={}
 for thread in (p/'task').iterdir():
  try:txt=(thread/'status').read_text()
  except FileNotFoundError:continue
  sw[thread.name]=int(next(x.split(':')[1] for x in txt.splitlines() if x.startswith('voluntary_ctxt_switches:')))
 m={l.split(':')[0]:int(l.split()[1])*1024 for l in (p/'smaps_rollup').read_text().splitlines()[1:]};ticks=(p/'stat').read_text().rsplit(')',1)[1].split();return dict(t=now()/1e9,cpu_s=(int(ticks[11])+int(ticks[12]))/os.sysconf('SC_CLK_TCK'),rss_bytes=m['Rss'],pss_bytes=m['Pss'],switches=sw)

def measure(block,state):
 d=bins/'bytecode'
 with home() as env,daemon(d,env) as (p,ep), contextlib.ExitStack() as stack:
  w,r=stack.enter_context(connection('product',d,env,ep));c=Client(w,r,d);c.discover();c.status()
  if state=='alone':stack.close()
  time.sleep(3);s=snapshot(p.pid);time.sleep(60);e=snapshot(p.pid);wall=e['t']-s['t'];assert wall>=59 and wall<80,(s,e)
  row={k:v for k,v in e.items() if k.endswith('_bytes')};row['cpu_pct']=(e['cpu_s']-s['cpu_s'])*100/wall
  if 'switches' in s:
   a,b=s['switches'],e['switches'];row['departed_threads']=sorted(a.keys()-b.keys());row['new_threads']=sorted(b.keys()-a.keys());row['switches_hz']=sum(v-a.get(k,0) for k,v in b.items())/wall;assert row['switches_hz']>=0
  else:
   for key in ('interrupt','package_idle'):row[key+'_hz']=(e[key]-s[key])/wall
  record('idle.jsonl',block=block,state=state,variant='bytecode',seconds=wall,start=s,end=e,**row)

if __name__=='__main__':
 shard=int(sys.argv[1]);assert 0<=shard<4
 for b in range(6*shard,6*shard+6):
  for state in order(['alone','connected'],b):
   print('idle',b,state,flush=True);faulthandler.dump_traceback_later(150,exit=True)
   try:
    for attempt in range(2):
     try:measure(b,state);break
     except sp.TimeoutExpired as e:
      record('counter-retries.jsonl',block=b,state=state,attempt=attempt+1,error=str(e))
      if attempt:raise
   finally:faulthandler.cancel_dump_traceback_later()
