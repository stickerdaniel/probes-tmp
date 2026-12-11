import sys,contextlib as ctx,statistics,time,json,subprocess as sp,faulthandler
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import bench as b
@ctx.contextmanager
def mini(kind,env):
 with b.child([b.bins/(kind+'.exe')],env) as p:
  line=p.stdout.readline().decode().strip();assert line.startswith('ready '),line
  try:yield p,line[6:]
  finally:p.terminate();p.wait(5)
class Meter:
 def __init__(self,io):self.io=io;self.ns=0
 def call(self,f,*args):
  t=b.now();v=f(*args);self.ns+=b.now()-t;return v
 def write(self,data):return self.call(self.io.write,data)
 def flush(self):return self.call(self.io.flush)
 def readline(self):return self.call(self.io.readline)
def trial(variant,route,env):
 d=b.bins/variant
 with b.daemon(d,env) as (p,ep), b.connection(route,d,env,ep) as (w,r):
  w=Meter(w);r=Meter(r);c=b.Client(w,r,d);c.discover();status=c.status();calls=[]
  for i in range(32):
   wt,rt,t=w.ns,r.ns,b.now();c.status();total=(c.received-t)/1e6;calls.append(dict(total=total,write=(w.ns-wt)/1e6,read=(r.ns-rt)/1e6))
  return dict(calls=calls,wire=dict(status=status,**c.check()))
if __name__=='__main__':
 for block in range(-1,24):
  for variant,route in b.order([(v,r) for v in ['bytecode','event'] for r in ['direct','thin','product']]+[('echo','rust')],block):
   print(block,variant,route,flush=True);faulthandler.dump_traceback_later(45,exit=True)
   with b.home() as env:
    if variant=='echo':
     with mini('echo',env) as (p,ep):
      pairs=[list(map(int,l.split())) for l in sp.check_output([b.bins/'echo-client.exe',ep],timeout=10).splitlines()];assert len(pairs)==32;row=dict(calls=[dict(total=t/1e6,write=w/1e6,read=(t-w)/1e6) for w,t in pairs])
    else:row=trial(variant,route,env)
    b.record('latency.jsonl',block=block,variant=variant,route=route,**row)
   faulthandler.cancel_dump_traceback_later()
