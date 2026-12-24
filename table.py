import json,glob,sys,collections
g=collections.OrderedDict()
for f in sorted(glob.glob(sys.argv[1]+'/**/*.json',recursive=True)):
    lab=f.split('/')[-1][:-5]
    for x in json.load(open(f)):
        if 'row' in x: g.setdefault((lab,x['row']),[]).append(x)
        elif 'calls' in x: g.setdefault((lab,f"{x['calls']} calls"),[]).append(x)
        elif 'missing' in x: print('MISSING',lab,x['missing'],json.dumps(x['page'])[:260])
        elif 'note' in x: print('NOTE',lab,x['note'],[c.get('text') for c in x['ipc'] if c.get('outcome')!='ok'])
for (lab,row),h in g.items():
    n=len(h); c=lambda q:sum(1 for x in h if q(x))
    if 'calls' in h[0]:
        print(f"{lab} | {row} | all open {c(lambda x:x['opened']==x['calls'])}/{n}",collections.Counter(o for x in h for o in x['others'])); continue
    print(f"{lab} | {row} | click==1 {c(lambda x:x['clicks']==1)}/{n} clicks {dict(collections.Counter(x['clicks'] for x in h))} | front {c(lambda x:x['inFront'])} | starts==1 {c(lambda x:x['starts']==1)} | presents {dict(collections.Counter(x['presents'] for x in h))} | 1 window {c(lambda x:len(x.get('windows') or [])==1)} browsers {dict(collections.Counter(x.get('browsers') for x in h))} | busy rounds {c(lambda x:any('busy' in str(i.get('text')) for i in x['ipc']))} | third {c(lambda x:x['third']['everInFront'])} | tabs {dict(collections.Counter(x['tabs'] for x in h))} | keydowns {dict(collections.Counter(sum(e['kind']=='keydown' and e.get('key')!='Tab' for e in x['events']) for x in h))} | first {[(x.get('windows') or [None])[0] for x in h][:10] if x.get('windows') is not None else ''}")
