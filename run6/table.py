import json,sys
rows=json.load(open(sys.argv[1])); by={}
for r in rows:
    if "row" in r: by.setdefault(r["row"],[]).append(r)
    else: print({k:(str(v)[:300]) for k,v in r.items()})
for n,h in by.items():
    print(f"| {n} | {sum(r['inFront'] for r in h)}/{len(h)} | {', '.join(r['front'] for r in h)} | covered {[r.get('covered') for r in h]} app {[r['appInFront'] for r in h]} opened {[r.get('openedAfter') for r in h]} {[r.get('detail') for r in h if r.get('detail')]}")
