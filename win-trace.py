import ctypes as C,sys,subprocess as sp,time,os,json,shutil,runpy,xml.etree.ElementTree as ET
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent));import bench as b
f=C.c_longlong();K=C.WinDLL('kernel32');K.QueryPerformanceFrequency(C.byref(f));freq=f.value
def q():
 t=C.c_longlong();K.QueryPerformanceCounter(C.byref(t));return t.value
idle=runpy.run_path(str(b.root/'win-idle.py'));trace=b.bins/'trace'
for route in ('direct','product'):
 with b.home() as env:
  target=Path(env['HOME'])/'trace';env['SYNTH_TRACE']=str(target)
  with b.daemon(trace,env) as (p,ep),b.connection(route,trace,env,ep) as (w,r):
   c=b.Client(w,r,trace);c.discover();c.status();calls=[]
   for i in range(48):
    t=q();c.status();calls.append([t,q()])
   c.check();a=q();time.sleep(2);z=q()
  # Context exit closes the connection then the daemon.
  named=[x for x in target.parent.glob('trace.*.json') if x.name==f'trace.{p.pid}.json'];assert len(named)==1,named
  events=json.loads(named[0].read_text());assert len(events)>48;b.record('trace.jsonl',route=route,frequency=freq,calls=calls,idle=[a,z],events=events,peers=[json.loads(f.read_text()) for f in target.parent.glob('trace.*.json') if f!=named[0]])
for kind in ['none','sleep','echo','bytecode-alone','event-alone']:
 with b.home() as env:
  import contextlib
  with (contextlib.nullcontext(None) if kind=='none' else idle['launch'](kind,env)) as p:
   time.sleep(1);timer=idle['timer']();target=Path(env['HOME'])/'energy.xml';rr=sp.run(['powercfg','/energy','/duration','5','/xml','/output',str(target)],timeout=35,capture_output=True);matching=[];categories=[]
   summary=[];requests=[];tags=[]
   if target.exists():
    tree=ET.parse(target);key=lambda e:e.tag.rsplit('}',1)[-1];tags=sorted(set(key(e) for e in tree.iter()));
    for n in tree.iter():
     own=(n.text or '').strip(); desc=' '.join([own,*n.attrib.keys(),*n.attrib.values()]).lower()
     if ('timer' in desc or 'resolution' in desc) and len(own)<300:summary.append({'tag':key(n),'text':own if '/' not in own and chr(92) not in own else 'path','attrs':[v for v in n.attrib.values() if '/' not in v and chr(92) not in v]})
     for ch in n:
      if p is None:continue
      text=(ch.text or '').strip().lower();suffix='sleep.exe' if kind=='sleep' else 'echo.exe' if kind=='echo' else 'ownmcp-engine.exe'
      if text.endswith(suffix) or text==str(p.pid):
       par=next((par for par in tree.iter() if n in list(par)),n);gpar=next((par2 for par2 in tree.iter() if par in list(par2)),par);piece=n if len(list(n.iter()))>6 else (par if len(list(par.iter()))>6 else gpar)
       requests.append([(key(el),[v for v in el.attrib.values() if '/' not in v and chr(92) not in v],(el.text or '').strip() if (el.text or '').strip().isdigit() else (suffix if (el.text or '').strip().lower().endswith(suffix) else '')) for el in piece.iter() if len((el.text or '').strip())<256][:60]);break
   b.record('energy.jsonl',case=kind,returncode=rr.returncode,reported=target.exists(),pid=p.pid if p else None,timer=timer,tags=tags,summary=summary,matching=requests)
