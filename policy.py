import ctypes,datetime as dt,json,os,re,signal,subprocess as sp,sys,tempfile,time,uuid
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from bench import bins,elapsed,home,now,order,out,record,trial
src=bins/'bytecode'; engine='ownmcp-engine'; predicate='process == "syspolicyd" AND (eventMessage CONTAINS "GK Xprotect results" OR eventMessage CONTAINS "GK performScan" OR eventMessage CONTAINS "GK scan complete")'
def worker(action,d):
 with home() as env:
  if action=='tool':result=trial('cold','bytecode',env,d)['first_ms']
  else:
   t=now();p=sp.run([d/engine,'--version'],env=env,cwd=env['HOME'],capture_output=True,timeout=15);result=elapsed(t);assert p.returncode==0 and b'0.1.0' in p.stdout,(p.returncode,p.stdout,p.stderr)
 return result

def execute(action,d):
 p=sp.Popen([sys.executable,'-I',__file__,'worker',action,str(d)],stdout=sp.PIPE,stderr=sp.PIPE,start_new_session=True)
 try:text,err=p.communicate(timeout=20)
 except sp.TimeoutExpired:
  os.killpg(p.pid,signal.SIGKILL);p.communicate();return dict(ok=False,error='20-second execution deadline')
 return dict(ok=True,latency_ms=float(text.strip())) if p.returncode==0 else dict(ok=False,rc=p.returncode,error=(text+err)[-1800:].decode(errors='replace'))

def correlate(rows,stream,show):
 lines=set((stream+'\n'+show).splitlines());stamps={};events=[]
 for line in sorted(lines):
  k=re.search(r'\(path: ([0-9a-f]+)\)',line)
  try:stamp=dt.datetime.strptime(line[:23],'%Y-%m-%d %H:%M:%S.%f').timestamp()
  except ValueError:continue
  kind=next((m for m in ('GK Xprotect results','GK performScan','GK scan complete') if m in line),None)
  if kind:
   events.append((stamp,kind,k[1] if k else None));p=re.search(r'file://([^ ,]+/ownmcp-engine)(?:$|\s)',line)
   if k and p:stamps[k[1]]=p[1]
 for r in rows:
  within=[(kind,k) for t,kind,k in events if r['epoch']-.002<=t<=r['end_epoch']+.002];same=[kind for kind,k in within if stamps.get(k)==r['path']];record('policy-log.jsonl',block=r['block'],state=r['state'],action=r['action'],path=r['path'],matched=same,temporal_only=[kind for kind,k in within if stamps.get(k)!=r['path']])
 return dict(all_events=len(events),any_mapped_engine=len(stamps),attributed_engines=len({v for v in stamps.values() if v in {r['path'] for r in rows}}))

def main():
 policy=sp.run(['/usr/sbin/spctl','--status'],capture_output=True,text=True);rows=[]; start=time.time()
 with tempfile.TemporaryDirectory(prefix='ownmcp-policy-',dir='/tmp') as temp:
  root=Path(temp).resolve(); log=root/'stream.log'
  with log.open('w') as f:
   live=sp.Popen(['/usr/bin/log','stream','--style','compact','--info','--predicate',predicate],stdout=f,stderr=f)
   try:
    time.sleep(1);assert execute('version',src)['ok'];assert execute('tool',src)['ok'];lib=ctypes.CDLL(None,use_errno=True)
    for b in range(24):
     for action,state in order([(a,s) for a in ('version','tool') for s in ('reused','fresh','fresh-q')],b):
      with tempfile.TemporaryDirectory(dir=root) as alt:
       d=src if state=='reused' else Path(alt);exe=d/engine
       if state!='reused':
        assert lib.clonefile(os.fsencode(src/engine),os.fsencode(exe),0)==0,ctypes.get_errno();assert exe.stat().st_ino!=(src/engine).stat().st_ino
        for name in ('ownmcp','ownmcp-stdio'):os.link(src/name,d/name)
       if state=='fresh-q':sp.run(['/usr/bin/xattr','-w','com.apple.quarantine','0083;'+format(int(time.time()),'x')+';Probe;'+str(uuid.uuid4()).upper(),exe],check=True)
       attrs=sp.check_output(['/usr/bin/xattr',exe],text=True).splitlines();assert ('com.apple.quarantine' in attrs)==(state=='fresh-q');t=time.time();r=execute(action,d);r.update(block=b,action=action,state=state,path=str(exe),inode=exe.stat().st_ino,epoch=t,end_epoch=time.time(),quarantine='com.apple.quarantine' in attrs);record('policy.jsonl',**r);rows.append(r)
   finally:
    live.terminate();live.wait(8)
  time.sleep(1);startstr=dt.datetime.fromtimestamp(start-2).strftime('%Y-%m-%d %H:%M:%S');hist=sp.run(['/usr/bin/log','show','--start',startstr,'--style','compact','--info','--predicate',predicate],capture_output=True,text=True,timeout=90);stats=correlate(rows,log.read_text(errors='replace'),hist.stdout);record('policy-context.jsonl',show_rc=hist.returncode,stream_rc=live.returncode,assessment=policy.stdout+policy.stderr,**stats)
 assert all(r['ok'] for r in rows if r['state']!='fresh-q')
if __name__=='__main__':
 if len(sys.argv)>1:print(worker(sys.argv[2],Path(sys.argv[3])))
 else:main()
