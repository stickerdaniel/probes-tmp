import sys,struct,time,contextlib as ctx,ctypes as C,runpy,faulthandler,subprocess as sp,shutil,os,xml.etree.ElementTree as ET
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent));import bench as b
mini=runpy.run_path(str(b.root/'win-latency.py'))['mini'];N=C.WinDLL('ntdll');K=C.WinDLL('kernel32');PS=C.WinDLL('psapi');K.OpenThread.restype=C.c_void_p;K.OpenProcess.restype=C.c_void_p;K.LocalFree.argtypes=[C.c_void_p];K.CloseHandle.argtypes=[C.c_void_p]
def timer():
 a,c,d=C.c_ulong(),C.c_ulong(),C.c_ulong();assert N.NtQueryTimerResolution(C.byref(a),C.byref(c),C.byref(d))==0;return dict(max_period_100ns=a.value,min_period_100ns=c.value,current_100ns=d.value)
def threads(pid):
 n=1<<21
 while True:
  buf=C.create_string_buffer(n);needed=C.c_ulong();code=N.NtQuerySystemInformation(5,buf,n,C.byref(needed));
  if code==0:break
  assert (code & 0xffffffff)==0xc0000004,hex(code);n=max(n*2,needed.value+65536)
 i=0
 while True:
  nxt,count=struct.unpack_from('<II',buf,i);who=struct.unpack_from('<Q',buf,i+80)[0]
  if who==pid:break
  assert nxt,('process not found',pid);i+=nxt
 cpu=sum(struct.unpack_from('<QQ',buf,i+40))/1e7
 result={};process=C.c_void_p(K.OpenProcess(0x410,0,pid));assert process.value
 try:
  for j in range(count):
   p=i+256+j*80; kernel,user,born=struct.unpack_from('<QQQ',buf,p);start,owner,tid=struct.unpack_from('<QQQ',buf,p+32);assert owner==pid,(owner,pid,count,p);sw,state,reason=struct.unpack_from('<III',buf,p+64)
   h=C.c_void_p(K.OpenThread(0x0840,0,tid));addr=C.c_void_p();desc=C.c_void_p();name=None
   if h.value:
    N.NtQueryInformationThread(h,9,C.byref(addr),8,None)
    if K.GetThreadDescription(h,C.byref(desc))==0 and desc.value:name=C.wstring_at(desc);K.LocalFree(desc)
    K.CloseHandle(h)
   address=addr.value or start;target=C.create_unicode_buffer(2048);mod=None;off=None
   if PS.GetMappedFileNameW(process,C.c_void_p(address),target,len(target)):
    mod=target.value.split('\\')[-1];mbi=C.create_string_buffer(48);
    if K.VirtualQueryEx(process,C.c_void_p(address),mbi,48):off=hex(address-struct.unpack_from('<Q',mbi,8)[0])
   result[str(tid)]=dict(id=tid,name=name or '',start=hex(address),kernel_start=hex(start),module=mod,rva=off,created=born,switches=sw,state=state,wait_reason=reason,cpu_s=(kernel+user)/1e7)
 finally:K.CloseHandle(process)
 return dict(t=b.now()/1e9,cpu_s=cpu,threads=result,timer=timer())
@ctx.contextmanager
def launch(kind,env):
 if kind in ('echo','sleep'):
  with mini(kind,env) as (p,ep):yield p
 else:
  variant,state=kind.split('-');d=b.bins/variant
  with b.daemon(d,env) as (p,ep),ctx.ExitStack() as st:
   w,r=st.enter_context(b.connection('direct',d,env,ep));c=b.Client(w,r,d);c.discover();c.status();c.check()
   if state=='alone':st.close()
   yield p
if __name__=='__main__':
 b.record('tools.jsonl',**{n:shutil.which(n) for n in ['xperf','wpr','powercfg','logman']})
 for block in range(6):
  for kind in b.order(['sleep','echo','bytecode-alone','bytecode-connected','event-alone','event-connected'],block):
   print(block,kind,flush=True);faulthandler.dump_traceback_later(60,exit=True)
   with b.home() as env:
    before=timer()
    with launch(kind,env) as p:
     time.sleep(3);a=threads(p.pid);time.sleep(12);z=threads(p.pid)
    b.record('threads.jsonl',block=block,kind=kind,pid=p.pid,before=before,start=a,end=z,after=timer())
   faulthandler.cancel_dump_traceback_later()
