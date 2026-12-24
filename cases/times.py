import sys
p=sys.argv[1]+"/apps/engine/test/recipe-cases.ts"; s=open(p).read()
def r(x,y):
    global s
    assert s.count(x)==1,x; s=s.replace(x,y)
r("  await seedAccounts(root, accounts);\n","  const t0 = performance.now();\n  await seedAccounts(root, accounts);\n  const t1 = performance.now();\n")
r("    await daemon.announced;\n","    await daemon.announced;\n    const t2 = performance.now();\n")
r("    const client = await mcpAt(target, profile);\n","    const t3 = performance.now();\n    const client = await mcpAt(target, profile);\n")
r("        const answer = await callers","        const c0 = performance.now();\n        const answer = await callers")
r("        followed = ","        console.log(`CALL ${face} ${tool} ${Math.round(performance.now() - c0)} ms`);\n        followed = ")
r("    const listed = await client.listed();\n","    console.log(`TIMES seed ${Math.round(t1 - t0)} start ${Math.round(t2 - t1)} grant ${Math.round(t3 - t2)} calls ${Math.round(performance.now() - t3)}`);\n    const listed = await client.listed();\n")
open(p,"w").write(s)
