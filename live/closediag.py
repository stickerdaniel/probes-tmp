p='apps/engine/test/fixture/live-reads.ts'; s=open(p,encoding='utf-8',newline='').read()
def sub(o,n):
    global s
    assert s.count(o)>=1,o; s=s.replace(o,n)
sub('        const isAsked = async () => over()','        const began = performance.now(); let was = "";\n        const isAsked = async () => { const now = JSON.stringify([over(), opened, windowOf() !== undefined, lines]); if (now !== was) console.log("DIAG", Math.round(performance.now() - began), (was = now)); return holds(); };\n        const holds = () => over()')
sub('          if (url.pathname !== "/") return false;\n          if (more)','          console.log("DIAG", Math.round(performance.now()), method, url.pathname + url.search);\n          if (url.pathname !== "/") return false;\n          if (more)')
open(p,'w',encoding='utf-8',newline='').write(s)
