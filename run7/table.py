import json,glob,collections
for sc in ("own","any"):
    by=collections.OrderedDict()
    for f in sorted(glob.glob(f'run7/front-{sc}-*/*.json')):
        for r in json.load(open(f)):
            if 'row' in r: by.setdefault(r['row'],[]).append(r)
            elif 'missing' in r or 'engineBehindThePipe' in r: print(f,{k:str(v)[:400] for k,v in r.items()})
    print("##",sc)
    for n,h in by.items():
        c=lambda g:sum(1 for r in h if g(r))
        fr=[next((s['at'] for s in r['seen'] if s['front']=='sign-in window'),None) for r in h]
        fr=[x for x in fr if x is not None]
        print(n,'| n',len(h),'reached',c(lambda r:r['reached']),'covered',c(lambda r:r['covered']),'FRONT',c(lambda r:r['inFront']),'third front',c(lambda r:r['third']['everInFront']),'tries answered',sum(t['answered'] for r in h for t in r['third']['tries']+[r['third']['after']]),'/',sum(4 for r in h))
        print('   app',collections.Counter(tuple(x.split(' ',3)[-1][:12] for x in r['appAllowed'])[:2] for r in h).most_common(3),'engine',collections.Counter(tuple(x.split()[-1] for x in r['engineAllowed'])[:3] for r in h).most_common(3),'presses',collections.Counter(r['presses'] for r in h).most_common(4))
        print('   final',collections.Counter(r['front'] for r in h),'pointer',collections.Counter((r.get('page') or {}).get('pointer') for r in h),'trusted',collections.Counter((r.get('page') or {}).get('trusted') for r in h),'first',(min(fr),max(fr)) if fr else None,'inj',collections.Counter(json.dumps(r['injected'][-1]) for r in h if r.get('injected')),'errs',c(lambda r:'error' in ((r.get('page') or {}).get('answer') or {})),'appfront',c(lambda r:r['appInFront']))
