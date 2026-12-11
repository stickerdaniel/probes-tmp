import sys,runpy,json,shutil,os
from pathlib import Path
root=Path(__file__).resolve().parent;os.environ['BUILD_VARIANTS']='bytecode'
g=runpy.run_path(str(root/'build.py'));globals().update({k:v for k,v in g.items() if k in ('src','run','sha','save','manifest','work','compilers','bins','info')})
p=src/'apps/engine/src/windows/pipe.ts';original=p.read_text();s=original;s='import { dlopen, FFIType, JSCallback } from "bun:ffi";\n'+s
start=s.index('const checks =');end=s.index('const overlapped',start)
s=s[:start]+'''const waits = new Map<bigint, () => void>();
const waiter = () => {
 const {symbols} = dlopen("kernel32.dll", {
  RegisterWaitForSingleObject: {args: [FFIType.ptr, FFIType.u64, FFIType.ptr, FFIType.u64, FFIType.u32, FFIType.u32], returns: FFIType.i32},
  UnregisterWaitEx: {args: [FFIType.u64, FFIType.u64], returns: FFIType.i32}
 });
 const notify = new JSCallback((id:bigint) => waits.get(BigInt(id))?.(), { args: [FFIType.u64, FFIType.u8], returns: FFIType.void, threadsafe:true });
 return {symbols,notify};
};
let waitAPI: ReturnType<typeof waiter> | undefined;
let next = 0n;
const onEvent = (event:bigint, cb:()=>void) => {
 const {symbols,notify} = waitAPI ??= waiter();
 const id=++next, token=new BigUint64Array(1);
 waits.set(id,()=>{waits.delete(id);symbols.UnregisterWaitEx(token[0]!,0n);cb();});
 if (!symbols.RegisterWaitForSingleObject(token,event,notify.ptr,id,0xffffffff,8)) throw new Error("RegisterWaitForSingleObject failed");
};
''' + s[end:];s=s.replace('poll(() => {','onEvent(event, () => {').replace('if (completion !== undefined) resolve(done(completion));\n      return completion !== undefined;', 'if (completion === undefined) throw new Error("event signaled before completion");\n      resolve(done(completion));');s=s.replace('if (stopped) return;', 'if (stopped) {api.CloseHandle(handle);return;}').replace('        api.CloseHandle(waiting);\n','');assert 'setInterval' not in s;p.write_text(s)
d=bins/'event';d.mkdir();cmd=[arg.replace(str(bins/'bytecode'),str(d)).replace('bytecode.json','event.json') for arg in manifest['build_commands']['bytecode']];manifest['build_commands']['event']=cmd;run(*cmd,cwd=src)
for f in (bins/'bytecode').iterdir():
 if f.name!='ownmcp-engine.exe':shutil.copy2(f,d)
for f in d.iterdir():manifest['binaries']['event/'+f.name]=info(f)
p.write_text(original);save()
for kind in ('sleep','echo'):
 exe=bins/(kind+'.exe');run(compilers[0],'build','--compile','--bytecode','--format=esm',root/(kind+'.ts'),'--outfile',exe);manifest['binaries'][exe.name]=info(exe)
run('rustc','-O',root/'echo-client.rs','-o',bins/'echo-client.exe');manifest['binaries']['echo-client.exe']=info(bins/'echo-client.exe');save()
