p="apps/engine/test/fixture/live-reads.ts"; s=open(p).read()
def r(a,b):
    global s
    assert s.count(a)==1,(a,s.count(a)); s=s.replace(a,b)
a="      const took = Math.round(performance.now() - firstAt);\n"
r(a,a+'''      const steps = [...readFileSync(path.join(folder, "engine.log"), "utf8").matchAll(/stopped at step ([a-zA-Z]+)/gu)].map(([, step]) => step).join(" ");
      console.log("TOOK", took, steps);
''')
r("    expect({\n      leaves: await ending(","    for (let n = 0; n < 12; n += 1) await ending(opens(\"/fine\", \"\"));\n    expect({\n      leaves: await ending(")
open(p,"w").write(s)
