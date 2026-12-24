import json,sys
rows=[]
def walk(s):
    for x in s.get('suites',[]): walk(x)
    for sp in s.get('specs',[]):
        for t in sp['tests']:
            m=[json.loads(a['description']) for a in t.get('annotations',[]) if a['type']=='meter']
            for r in t['results']:
                m2=[json.loads(a['description']) for a in r.get('annotations',[]) if a['type']=='meter'] or m
                rows.append((r['duration']/1000,r['status'],sp['file'],sp['line'],m2[-1] if m2 else None))
walk(json.load(open(sys.argv[1])))
for f in sorted({r[2] for r in rows}):
    x=[r for r in rows if r[2]==f]; m=[r for r in x if r[4] and r[4]['ms']>0]
    rate=sorted(r[4]['frames']*1000/r[4]['ms'] for r in m); gap=sorted(r[4]['gap'] for r in m); d=sorted(r[0] for r in x)
    q=lambda v,p: v[min(len(v)-1,int(len(v)*p))] if v else None
    print(f"## {f}: {len(x)} tests, not passed {[r[3] for r in x if r[1]!='passed']}, seconds median {q(d,.5):.1f} max {d[-1]:.1f} | frames per s median {q(rate,.5):.0f} p10 {q(rate,.1):.0f} min {rate[0]:.0f} | longest gap median {q(gap,.5)} ms max {gap[-1]} ms")
    for r in sorted(x,key=lambda r:-r[0])[:6]: print(f"   line {r[3]} {r[1]} {r[0]:.1f} s", r[4] and f"{r[4]['frames']*1000/max(1,r[4]['ms']):.1f} frames/s, gap {r[4]['gap']} ms, {r[4]['changes']} changes in {r[4]['ms']} ms")
