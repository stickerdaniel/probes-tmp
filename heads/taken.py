import subprocess, sys
f='packages/core/journal.ts'
s=open(f,encoding='utf-8',newline='').read()
a='{ _tag: "Taken", winner: winner.id }'
assert s.count(a)==1
open(f,'w',encoding='utf-8',newline='').write(s.replace(a,'({ _tag: "Taken", receipt: actionReceiptOf(winner) } as never)'))
r=subprocess.run(['bun','test','--timeout','120000','./packages/core/dispatcher.test.ts','-t','names the winner alone'],capture_output=True,text=True)
open(f,'w',encoding='utf-8',newline='').write(s)
t=r.stdout+r.stderr
print(t)
red=r.returncode!=0 and 'expect(received).toEqual(expected)' in t and '"seen": "result of the other tool"' in t
print('PLANTED FAULT', 'red by assertion' if red else 'NOT PROVEN')
sys.exit(0 if red else 1)
