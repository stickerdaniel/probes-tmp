import sys,json,statistics as st,time,gzip,faulthandler,hashlib,subprocess as sp,os
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
import bench as b
import psutil
manifest=json.loads((b.out/'build.json').read_text());names=list(manifest['build_commands']);assert len(names)==7,names
for name in names:
 p=b.bins/name/('ownmcp-engine'+b.ext); sha=hashlib.file_digest(p.open('rb'),'sha256').hexdigest();assert sha==manifest['binaries'][f'{name}/{p.name}']['sha256'];data=p.read_bytes();b.record('sizes.jsonl',variant=name,bytes=len(data),gzip_bytes=len(gzip.compress(data,compresslevel=9,mtime=0)),sha256=sha);del data
for block in range(-1,24):
 for name in b.order(names,block):
  print('compiler',block,name,flush=True);faulthandler.dump_traceback_later(60,exit=True);d=b.bins/name
  with b.home() as env:
   start=b.now()
   with b.daemon(d,env) as (p,ep):
    ready=b.elapsed(start)
    with b.connection('product',d,env,ep) as (w,r):
     c=b.Client(w,r,d);disc=c.discover();v=c.status();first=(c.received-start)/1e6;wire=c.check()
    if block>=0 and block%4==0:
     time.sleep(3);mem=psutil.Process(p.pid).memory_info()._asdict();extra={}
     if b.mac:extra=json.loads(sp.check_output([b.bins/'usage',str(p.pid)]))
     elif not b.win:extra={'pss':psutil.Process(p.pid).memory_full_info().pss}
     b.record('memory.jsonl',block=block,variant=name,**mem,extra=extra)
    b.record('compiler.jsonl',block=block,variant=name,first_ms=first,ready_ms=ready,wire=dict(discover=disc,status=v,**wire))
  faulthandler.cancel_dump_traceback_later()
