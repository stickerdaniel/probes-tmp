import runpy,os,shutil
from pathlib import Path
root=Path(__file__).resolve().parent;os.environ['BUILD_VARIANTS']='bytecode';g=runpy.run_path(str(root/'build.py'));globals().update({k:v for k,v in g.items() if k in ('src','run','save','manifest','work','bins','compilers','info')})
p=src/'apps/engine/src/windows/pipe.ts';s=p.read_text();s='''import {writeFileSync} from 'node:fs';
import {dlopen,FFIType} from 'bun:ffi';
const {symbols: clock}=dlopen('kernel32.dll',{QueryPerformanceCounter:{args:[FFIType.ptr],returns:FFIType.i32}});
const q=new BigInt64Array(1);const stamp=()=>{clock.QueryPerformanceCounter(q);return Number(q[0]);};
const log:unknown[]=[];let seq=0;const dump=()=>{if(process.env.SYNTH_TRACE)writeFileSync(process.env.SYNTH_TRACE+'.'+process.pid+'.json',JSON.stringify(log));};process.on('exit',dump);
'''+s
s=s.replace('for (const check of checks)',"log.push(['tick',stamp(),checks.size]);\n  for (const check of checks)");s=s.replace('const overlapped = (handle: bigint,','const overlapped = (op: string, handle: bigint,');s=s.replace('overlapped(handle, (block) => api.ReadFile','overlapped("read", handle, (block) => api.ReadFile').replace('overlapped(handle, (block) => api.WriteFile','overlapped("write", handle, (block) => api.WriteFile').replace('overlapped(handle, (block) => api.ConnectNamedPipe','overlapped("accept", handle, (block) => api.ConnectNamedPipe');s=s.replace('  const block = new Uint8Array(32);','  const id=++seq;log.push(["start",stamp(),op,id]);\n  const block = new Uint8Array(32);');s=s.replace('    api.CloseHandle(event);','    log.push(["done",stamp(),op,id,completion]);\n    api.CloseHandle(event);');s=s.replace('  return new Promise((resolve) =>','  log.push(["pending",stamp(),op,id]);\n  return new Promise((resolve) =>');s=s.replace('      security.free();','      dump();security.free();');p.write_text(s);d=bins/'trace';d.mkdir();cmd=[a.replace(str(bins/'bytecode'),str(d)).replace('bytecode.json','trace.json') for a in manifest['build_commands']['bytecode']];run(*cmd,cwd=src);manifest['build_commands']['trace']=cmd
for f in (bins/'bytecode').iterdir():
 if f.name!='ownmcp-engine.exe':shutil.copy2(f,d)
for f in d.iterdir():manifest['binaries']['trace/'+f.name]=info(f)
exe=bins/'sleep.exe';run(compilers[0],'build','--compile','--bytecode','--format=esm',root/'sleep.ts','--outfile',exe);manifest['binaries'][exe.name]=info(exe);save()
