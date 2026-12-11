import ctypes as C,subprocess as sp,sys,os,runpy,time,json,hashlib,contextlib as ctx,concurrent.futures as cf
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent));import bench as b
idle=runpy.run_path(str(b.root/'win-idle.py'));timer=idle['timer'];snap=idle['threads'];mini=idle['mini'];base=b.bins.parent;compiler=Path(os.environ['RUNNER_TEMP'])/'build-lab'/'1.4.5'/'bun.exe';p=base/'interval.ts';p.write_text("let ticks=0;setInterval(()=>++ticks,5);process.stdin.on('data',()=>console.log(ticks));console.log('ready interval');");binary=b.bins/'interval.exe';sp.run([compiler,'build','--compile','--bytecode','--format=esm',p,'--outfile',binary],check=True);m=json.loads((b.out/'build.json').read_text());m['binaries']['interval.exe']=dict(bytes=binary.stat().st_size,sha256=hashlib.file_digest(binary.open('rb'),'sha256').hexdigest());(b.out/'build.json').write_text(json.dumps(m,indent=2))
for block in range(4):
 for kind in b.order(['interval','sleep'],block):
  with b.home() as env,mini(kind,env) as (p,ep):
   time.sleep(2)
   def count():
    if kind!='interval':return 0
    p.stdin.write(b'.\n');p.stdin.flush();return int(p.stdout.readline())
   n=count();a=snap(p.pid);time.sleep(8);z=snap(p.pid);q=count();b.record('controls.jsonl',kind=kind,block=block,ticks=q-n,start=a,end=z)
K=C.WinDLL('kernel32');K.OpenProcess.restype=C.c_void_p
def handles(pid):
 h=C.c_void_p(K.OpenProcess(0x1000,0,pid));n=C.c_ulong();assert h.value and K.GetProcessHandleCount(h,C.byref(n));K.CloseHandle(h);return n.value
for variant in ['bytecode','event']:
 with b.home() as env,b.daemon(b.bins/variant,env) as (p,ep):
  d=b.bins/variant
  def one(i):
   if i%4==0:
    with open(ep,'r+b',buffering=0) as w:w.write(b'ownmcp mcp\n')
   else:
    with b.connection('direct',d,env,ep) as (w,r):
     c=b.Client(w,r,d);c.discover();c.status()
  # Permit transient pipe-busy across concurrent opens while each accept posts its successor.
  def retry(i):
   for j in range(100):
    try:return one(i)
    except OSError as e:
     if getattr(e,'winerror',None)!=231 and e.errno!=22:raise
     time.sleep(.005)
   raise RuntimeError('open retry budget expired')
  with cf.ThreadPoolExecutor(max_workers=4) as pool:
   list(pool.map(retry,range(16)));time.sleep(1);h=[handles(p.pid)]
   for j in range(6):list(pool.map(retry,range(64)));time.sleep(1);h.append(handles(p.pid))
  with b.connection('direct',d,env,ep) as (w,r):c=b.Client(w,r,d);c.discover();c.status();wire=c.check()
  b.record('lifecycle.jsonl',variant=variant,handle_counts=h,requests_per_batch=64,batches=6,concurrency=4,wire=wire)
