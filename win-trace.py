import ctypes as C,sys,subprocess as sp,time,os,json,shutil,runpy,xml.etree.ElementTree as ET
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent));import bench as b
f=C.c_longlong();K=C.WinDLL('kernel32');K.QueryPerformanceFrequency(C.byref(f));freq=f.value
def q():
 t=C.c_longlong();K.QueryPerformanceCounter(C.byref(t));return t.value
idle=runpy.run_path(str(b.root/'win-idle.py'));trace=b.bins/'trace'
with b.home() as env:
 target=Path(env['HOME'])/'trace';env['SYNTH_TRACE']=str(target)
 with b.daemon(trace,env) as (p,ep),b.connection('direct',trace,env,ep) as (w,r):
  c=b.Client(w,r,trace);c.discover();c.status();calls=[]
  for i in range(48):
   t=q();c.status();calls.append([t,q()])
  c.check();a=q();time.sleep(2);z=q()
 # Context exit closes the connection then the daemon.
 named=[x for x in target.parent.glob('trace.*.json') if x.name==f'trace.{p.pid}.json'];assert len(named)==1,named
 events=json.loads(named[0].read_text());assert len(events)>48;b.record('trace.jsonl',frequency=freq,calls=calls,idle=[a,z],events=events)
for kind in ['none','sleep','bytecode-alone']:
 with b.home() as env:
  import contextlib
  with (contextlib.nullcontext(None) if kind=='none' else idle['launch'](kind,env)) as p:
   time.sleep(1);timer=idle['timer']();target=Path(env['HOME'])/'energy.xml';rr=sp.run(['powercfg','/energy','/duration','5','/xml','/output',str(target)],timeout=35,capture_output=True);matching=[];categories=[]
   if target.exists():
    tree=ET.parse(target)
    for entry in tree.iter():
     if entry.tag.rsplit('}',1)[-1] not in ('Issue','EnergyIssue'):continue
     text=' '.join(entry.itertext());
     if 'timer resolution' in text.lower() or 'timer request' in text.lower():
      categories.append({'tag':entry.tag,'matches_process':p is not None and str(p.pid) in text,'matches_exe':kind!='none' and ('sleep.exe' if kind=='sleep' else 'ownmcp-engine.exe') in text.lower()});
      if categories[-1]['matches_exe']:matching.append([e.text for e in entry.iter() if e.text and e.text.strip().isdigit()])
   b.record('energy.jsonl',case=kind,returncode=rr.returncode,reported=target.exists(),pid=p.pid if p else None,timer=timer,relevant=categories,matched_numeric_fields=matching)
