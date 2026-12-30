import subprocess,sys,os
from concurrent.futures import ThreadPoolExecutor
import shutil,tempfile
R=sys.argv[1]+'/release'
s=open(R+'/bridge-imports.ts').read()
F={
'no child_process':('"node:vm", "node:child_process", "node:cluster", "bun:ffi"] as const;\nconst var','"node:vm", "node:cluster", "bun:ffi"] as const;\nconst var'),
'no cluster':('"node:child_process", "node:cluster", "bun:ffi"] as const;\nconst var','"node:child_process", "bun:ffi"] as const;\nconst var'),
'no ffi module':('"node:cluster", "bun:ffi"] as const;\nconst var','"node:cluster"] as const;\nconst var'),
'no bare name':(' || name === `node:${node.text}`',''),
'no dlopen':('"_compile", "dlopen"] as const','"_compile"] as const'),
'no FFI member':('if (member === "FFI") return "bun:ffi";',''),
'no spawnSync':('"spawn", "spawnSync", "$"','"spawn", "$"'),
'no shell':('"spawnSync", "$"]','"spawnSync"]'),
'no spawn':('["spawn", "spawnSync"','["spawnSync"'),
'no other use':('member === undefined || starting.includes(member) ? "Bun"','member !== undefined && starting.includes(member) ? "Bun"'),
'global Bun unseen':(': memberOf(node) === "Bun");',': false);'),
'every Bun member':('member === undefined || starting.includes(member) ? "Bun" : undefined','"Bun"'),
'typeof counts':(' || ts.isTypeOfExpression(node.parent)',''),
'a key counts':('node.text === "Bun" && !isKey(node)','node.text === "Bun"'),
'every text bun':('ts.isImportDeclaration(node.parent) || ts.isExportDeclaration(node.parent) || ts.isCallExpression(node.parent) ? "Bun" : undefined','"Bun"'),
'no bun export':(' || ts.isExportDeclaration(node.parent)',''),
'no bun call':(' || ts.isCallExpression(node.parent)',''),
'no bun import':('ts.isImportDeclaration(node.parent) || ts.isExp','ts.isExp'),
'variable in quotes unseen':(' ?? variables.find((name) => name === node.text);',';'),
'variable as name unseen':('return variables.find((name) => name === node.text);\n  if (!isBun','return undefined;\n  if (!isBun'),
'no BUN_OPTIONS':('["BUN_BE_BUN", "BUN_OPTIONS"] as','["BUN_BE_BUN"] as'),
}
def one(it):
  n,(a,b)=it
  if s.count(a)!=1: return n,'NO MATCH %d'%s.count(a)
  f=f'{R}/zz-{abs(hash(n))}'
  t=open(R+'/bridge-imports.test.ts').read()
  open(f+'.ts','w').write(s.replace(a,b)); open(f+'.test.ts','w').write(t.replace('./bridge-imports.ts','./'+os.path.basename(f)+'.ts'))
  try:
    r=subprocess.run(['timeout','-k','10','100','bun','test','--timeout','30000',f+'.test.ts'],cwd=R+'/..',capture_output=True,text=True,env={**os.environ,'CLAUDECODE':''})
    red=[l for l in (r.stdout+r.stderr).splitlines() if l.startswith('(fail)')]
    return n,('red %d'%len(red) if r.returncode==1 and red else 'GREEN rc %d'%r.returncode)
  finally: os.remove(f+'.ts'); os.remove(f+'.test.ts')
with ThreadPoolExecutor(3) as e:
  rows=list(e.map(one,F.items()))
for n,r in rows: print('FAULT',r,'|',n)
sys.exit(any(not r.startswith('red') for _,r in rows))
