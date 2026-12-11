import runpy,sys,subprocess as sp,os,time,json,struct,hashlib
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent));import bench as b
s=runpy.run_path(str(b.root/'win-idle.py'));vs=Path(os.environ['ProgramFiles(x86)'])/'Microsoft Visual Studio/Installer/vswhere.exe';out=sp.check_output([vs,'-latest','-products','*','-requires','Microsoft.VisualStudio.Component.VC.Tools.x86.x64','-property','installationPath']);vc=Path(out.decode().strip())/'VC/Auxiliary/Build/vcvars64.bat';batch=Path(os.environ['RUNNER_TEMP'])/'compile-sampler.cmd';sampler=b.bins/'stack-sample.exe';batch.write_text(f'@call "{vc}"\n@cl /nologo /O2 /EHsc "{b.root / "stack-sample.cpp"}" dbghelp.lib psapi.lib /Fe:"{sampler}"\n');sp.run(['cmd','/c',batch],cwd=str(batch.parent),check=True)
for variant in ['bytecode','event']:
 with b.home() as env,s['launch'](variant+'-alone',env) as p:
  ex=(b.bins/variant/'ownmcp-engine.exe').read_bytes();pe=struct.unpack_from('<I',ex,0x3c)[0];sections=struct.unpack_from('<H',ex,pe+6)[0];base=pe+24+struct.unpack_from('<H',ex,pe+20)[0];
  for j in range(sections):
   off=base+40*j
   if ex[off:off+8].rstrip(b'\0')==b'.text':
    size,rva,raw,at=struct.unpack_from('<IIII',ex,off+8);b.record('text-digests.jsonl',variant=variant,size=size,rva=rva,raw=raw,sha256=hashlib.sha256(ex[at:at+raw]).hexdigest());break
  del ex;time.sleep(3)
  for n,duration in enumerate([12,30,60]):
   stacks={}
   for l in sp.check_output([sampler,str(p.pid)],timeout=10).decode().splitlines():
    tid,depth,module,rva=l.split();stacks.setdefault(tid,[]).append([module,rva]);
   assert any(len(v)>5 for v in stacks.values());a=s['threads'](p.pid);time.sleep(duration);z=s['threads'](p.pid);b.record('stacks.jsonl',variant=variant,window=n,duration=duration,start=a,end=z,stacks=stacks)
