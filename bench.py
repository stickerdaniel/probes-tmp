import contextlib as ctx, faulthandler, io, json, os, random, socket, statistics, subprocess as sp, sys, tempfile, time, traceback
from pathlib import Path
root=Path(__file__).resolve().parent
out=root/'out'; bins=root/'bins'; win=os.name=='nt'; mac=sys.platform=='darwin'; ext='.exe' if win else ''
stderr_sink=tempfile.TemporaryFile()
now=time.perf_counter_ns
elapsed=lambda t:(now()-t)/1e6
meta={'io.modelcontextprotocol/protocolVersion':'2026-07-28','io.modelcontextprotocol/clientInfo':{'name':'synthetic','version':'1'},'io.modelcontextprotocol/clientCapabilities':{}}
@ctx.contextmanager
def home():
 with tempfile.TemporaryDirectory(dir=None if win else '/tmp',prefix='perf-') as h:
  env={k:v for k,v in os.environ.items() if k.upper() in ['PATH','COMSPEC','SYSTEMROOT','WINDIR','PATHEXT','PROCESSOR_ARCHITECTURE','NUMBER_OF_PROCESSORS','SYSTEMDRIVE']}
  env.update(HOME=h,USERPROFILE=h,LOCALAPPDATA=h,APPDATA=h,TMP=h,TEMP=h,TMPDIR=h,XDG_DATA_HOME=h,XDG_RUNTIME_DIR=h,LANG='C.UTF-8');yield env
@ctx.contextmanager
def child(cmd,env):
 p=sp.Popen(cmd,stdin=-1,stdout=-1,stderr=stderr_sink,env=env,cwd=env['HOME'])
 try:yield p
 except BaseException:
  print('child error:',p.pid,p.poll(),cmd,flush=True);stderr_sink.seek(0);print(stderr_sink.read()[-2500:].decode(errors='replace'),flush=True);raise
 finally:
  if p.poll() is None:
   if not p.stdin.closed:p.stdin.close()
   try:p.wait(3)
   except sp.TimeoutExpired:p.kill();p.wait(5)
  p.stdout.close();p.stdin.close()
@ctx.contextmanager
def daemon(d,env):
 with child([d/('ownmcp-engine'+ext),'daemon','--supervised'],env) as p:
  line=p.stdout.readline().decode().rstrip('\r\n');assert line.startswith('ready '),line
  ep=line[6:];assert (ep.startswith('\\\\.\\pipe\\dev.ownmcp.desktop-') if win else Path(ep).is_socket()),ep
  yield p,ep
  p.stdin.close();assert p.wait(10)==0,p.returncode
@ctx.contextmanager
def connection(kind,d,env,ep):
 if kind=='direct':
  with ctx.ExitStack() as stack:
   if win:
    w=stack.enter_context(open(ep,'r+b',buffering=0));r=stack.enter_context(io.BufferedReader(w))
   else:
    s=stack.enter_context(socket.socket(socket.AF_UNIX));s.settimeout(15);s.connect(ep);w=stack.enter_context(s.makefile('wb'));r=stack.enter_context(s.makefile('rb'))
   w.write(b'ownmcp mcp\n');w.flush();yield w,r;w.write(b'\0');w.flush();assert r.read(1)==b'\0'
 else:
  with child([d/(('thin-stdio' if kind=='thin' else 'ownmcp-stdio')+ext)],env) as p:
   yield p.stdin,p.stdout;p.stdin.close();assert p.wait(10)==0,p.returncode
class Client:
 def __init__(self,w,r,d):self.w=w;self.r=r;self.id=0;self.d=d
 def rpc(self,method,args,with_meta=True):
  self.id+=1;self.w.write(json.dumps(dict(jsonrpc='2.0',id=self.id,method=method,params={**args,**({'_meta':meta} if with_meta else {})}),separators=(',',':')).encode()+b'\n');self.w.flush()
  while True:
   data=self.r.readline();received=now();assert data,'EOF awaiting '+method;value=json.loads(data);assert value['jsonrpc']=='2.0'
   if value.get('id')==self.id:self.received=received;return value
 def discover(self):
  res=self.rpc('server/discover',{})['result']['supportedVersions'];assert res==['2026-07-28'],res;return res
 def status(self):
  res=self.rpc('tools/call',dict(name='ownmcp_status_show',arguments={}))['result'];v=res['structuredContent'];assert v==json.loads(res['content'][0]['text']) and v['version']=='0.1.0' and Path(v['command']).resolve()==(self.d/('ownmcp'+ext)).resolve(),res;return v
 def check(self):
  tools=sorted(t['name'] for t in self.rpc('tools/list',{})['result']['tools']);assert tools==['ownmcp_client_list','ownmcp_schema','ownmcp_settings_set','ownmcp_settings_show','ownmcp_status_show'],tools
  miss=self.rpc('tools/call',dict(name='missing_probe',arguments={}))['error'];assert miss==dict(code=-32602,message="Tool 'missing_probe' not found"),miss
  init=self.rpc('initialize',dict(protocolVersion='2025-03-26',capabilities={},clientInfo={'name':'synthetic','version':'1'}),False)['error'];assert init['code']==-32022,init
  return dict(tools=tools,missing=miss,initialize=init)
def prime(d,e,ep):
 with connection('direct',d,e,ep) as (w,r):c=Client(w,r,d);c.discover();c.status()
def trial(scene,variant,env,d=None):
 d=d or bins/(variant if scene=='cold' else 'bytecode');kind='product' if scene=='cold' else variant
 start=now()
 with daemon(d,env) as (p,ep):
  ready=elapsed(start)
  if scene=='running':prime(d,env,ep);start=now()
  with connection(kind,d,env,ep) as (w,r):
   c=Client(w,r,d);versions=c.discover();value=c.status();first=(c.received-start)/1e6;validated=elapsed(start);calls=[];overhead=[]
   for _ in range(12):t=now();c.status();calls.append((c.received-t)/1e6);overhead.append((now()-c.received)/1e6)
   wire=c.check()
 return dict(first_ms=first,validated_first_ms=validated,validation_overhead_ms=overhead,ready_ms=ready,repeat_ms=statistics.median(calls),calls_ms=calls,endpoint=ep,wire=dict(discover=versions,status=value,**wire,eof=True))
def record(file,**row):
 with (out/file).open('a',encoding='utf-8') as f:print(json.dumps(row),file=f)
def order(keys,b):
 keys=list(keys);random.Random(334+b//2).shuffle(keys);return keys if b%2==0 else keys[::-1]
def main():
 keys=[('cold',x) for x in ('current','bytecode','aot') if (bins/x).is_dir()]+[('running',v) for v in ('product','thin','direct')];errs={}
 for b in range(-1,24):
  for s,v in order(keys,b):
   if errs.get((s,v),0)>=2:continue
   print('trial',b,s,v,flush=True);faulthandler.dump_traceback_later(40,exit=True)
   try:
    with home() as env:row=trial(s,v,env)
    record('timing.jsonl',block=b,scene=s,variant=v,**row)
   except Exception as e:
    traceback.print_exc();errs[s,v]=errs.get((s,v),0)+1;record('errors.jsonl',block=b,scene=s,variant=v,error=repr(e))
   finally:faulthandler.cancel_dump_traceback_later()
 assert not errs,errs
if __name__=='__main__':main()
