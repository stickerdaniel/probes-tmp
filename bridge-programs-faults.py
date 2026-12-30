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
'no dlopen':('"_compile", "dlopen", "execve"] as const','"_compile", "execve"] as const'),
'no FFI member':('if (member === "FFI") return "bun:ffi";',''),
'no member spawn':('["spawn", "spawnSync"','["spawnSync"'),
'no member spawnSync':('"spawn", "spawnSync"','"spawn"'),
'no member $':(' "$",',''),
'no member cron':(' "cron",',''),
'no member openInEditor':(' "openInEditor",',''),
'no member WebView':(' "WebView",',''),
'no member ModuleGraph':(' "ModuleGraph",',''),
'no member plugin':(', "plugin"]',']'),
'assigned key is a key':(' && !isAssigned(node.parent))',')'),
'left or right of =':(' && parent.parent.left === parent',''),
'each operator beside an object':(' && parent.parent.operatorToken.kind === ts.SyntaxKind.EqualsToken',''),
'no other use':('member === undefined || escaping.includes(member) ? "Bun"','member !== undefined && escaping.includes(member) ? "Bun"'),
'global Bun unseen':(': memberOf(node) === "Bun");',': false);'),
'every Bun member':('member === undefined || escaping.includes(member) ? "Bun" : undefined','"Bun"'),
'typeof counts':(' || ts.isTypeOfExpression(node.parent)',''),
'a key counts':('node.text === "Bun" && !isKey(node)','node.text === "Bun"'),
'every text bun':('return isImported(node) ? "Bun" : undefined','return "Bun"'),
'no execve':('"dlopen", "execve"] as const','"dlopen"] as const'),
'no loadExtension':('  if (memberOf(node) === "loadExtension") return "loadExtension";\n',''),
'no import':('ts.isImportDeclaration(node.parent) || ts.isExp','ts.isExp'),
'no export':(' || ts.isExportDeclaration(node.parent)',''),
'any argument':(' && node.parent.arguments[0] === node',''),
'any callee':(' && isImportCall(node.parent.expression)',''),
'no plain callee':('member === undefined || loaders.includes(member)','member !== undefined && loaders.includes(member)'),
'no loader member':('member === undefined || loaders.includes(member)','member === undefined'),
'no require':('loaders = ["require", "getBuiltinModule"]','loaders = ["getBuiltinModule"]'),
'no getBuiltinModule':('loaders = ["require", "getBuiltinModule"]','loaders = ["require"]'),
'no hidden name':('  if (hidesItsName(node)) return "require() of a computed name";\n',''),
'literal: any callee':('ts.isCallExpression(parent) && parent.expression === callee && parent.arguments[0]','ts.isCallExpression(parent) && parent.arguments[0]'),
'literal: no name':('parent.arguments[0] !== undefined && ts.isStringLiteralLike(parent.arguments[0])','(parent.arguments[0] === undefined || ts.isStringLiteralLike(parent.arguments[0]))'),
'literal: any name':('parent.arguments[0] !== undefined && ts.isStringLiteralLike(parent.arguments[0])','parent.arguments[0] !== undefined'),
'renamed is declared':('parent.name === node && parent.propertyName === undefined','(parent.name === node || parent.propertyName === node)'),
'renamed part is declared':('parent.name === node && parent.propertyName === undefined','parent.name === node || ts.isBindingElement(parent)'),
'no import declared':(' || ts.isImportSpecifier(parent)) return',') return'),
'no part declared':('ts.isBindingElement(parent) || ts.isImp','ts.isImp'),
'no variable declared':('(ts.isVariableDeclaration(parent) || ts.isP','(ts.isP'),
'no parameter declared':(' || ts.isParameter(parent)',''),
'a value is declared':('ts.isFunctionDeclaration(parent)) && parent.name === node','ts.isFunctionDeclaration(parent))'),
'made: no literal':('return isLiteralCall(call) || (ts','return (ts'),
'made: any variable':(' && call.parent.name.text === "require"',''),
'made: no variable':('return isLiteralCall(call) || (ts.isVariableDeclaration(call.parent) && ts.isIdentifier(call.parent.name) && call.parent.name.text === "require")','return isLiteralCall(call)'),
'maker passes':('if (name === "createRequire") return !isMadeRequire(whole)','if (name === "createRequire") return false'),
'member is no whole':('node.parent.name === node ? node.parent : node;\n  if','false ? node.parent : node;\n  if'),
'require: no typeof':(' && !ts.isTypeOfExpression(whole.parent)',''),
'require: no truth':(' && !readsTruth(whole)',''),
'require: no resolve':(' && memberOf(whole.parent) !== "resolve"',''),
'every text cluster':('return isImported(node) ? "node:cluster" : undefined','return "node:cluster"'),
'no text cluster':('return isImported(node) ? "node:cluster" : undefined','return undefined'),
'no truth':(' || readsTruth(node)) return undefined',') return undefined'),
'each sign':('return parent.operator === ts.SyntaxKind.ExclamationToken','return true'),
'no negation':('return parent.operator === ts.SyntaxKind.ExclamationToken','return false'),
'no if':('ts.isIfStatement(parent) || ',''),
'no while':('ts.isWhileStatement(parent) || ',''),
'no do':(' || ts.isDoStatement(parent)',''),
'no for':('ts.isForStatement(parent) || ts.isC','ts.isC'),
'no choice':(' || ts.isConditionalExpression(parent)',''),
'each part of for and choice':('return parent.condition === node','return true'),
'no brackets':('ts.isParenthesizedExpression(parent) || (','('),
'no and':('ts.SyntaxKind.AmpersandAmpersandToken, ',''),
'no or':(', ts.SyntaxKind.BarBarToken',''),
'each operator':(' && [ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken].includes(parent.operatorToken.kind)',''),
'a chain anywhere':('return isPassed && readsTruth(parent)','return isPassed'),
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
