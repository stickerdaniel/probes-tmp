import json,glob,collections,statistics as s
for m in '123':
    rows=[];miss=[];calls=collections.defaultdict(list);lags=[];hold=0;rmrounds=0;fails=[]
    for f in glob.glob(f'run14/front-starts-{m}/starts-*.json'):
        d=json.load(open(f)); n=int(f.split('-')[-1][:-5])
        eng=[l for e in d if 'engineLines' in e for x in e['engineLines'] for l in x]
        r=[x for x in d if 'row' in x]
        if not r: fails.append((n,[x.get('missing') for x in d if 'missing' in x])); continue
        x=r[0]; rows.append((n,(x['windows'] or [None])[0],x['front'],x['clicks'],x['starts'],x['title']))
        if any(l.get('name')=='RmStartSession' for l in eng): rmrounds+=1
        st=next((l for l in eng if l['kind']=='start'),None); pipe=next((l for l in eng if l.get('name')=='CreateNamedPipeW first'),None)
        for l in eng:
            if l['kind']=='call' and l['ms']>=100: calls[l['name'][:90]].append((l['ms'],n))
            if l['kind']=='lag' and l['ms']>=1000: lags.append((l['ms'],n))
    rows.sort(); w=[r[1] for r in rows if r[1]]
    print(f'== machine {m}: rounds',len(rows),'no window',[r for r in rows if not r[1]],'fails',fails,'front ok',sum(r[2]=='sign-in window' for r in rows))
    print(' window ms: round1',rows[0][1],'median',s.median(w),'max',sorted([(r[1],r[0]) for r in rows if r[1]])[-6:],'rm rounds',rmrounds)
    print(' lag>=1s',sorted(lags,reverse=True)[:12])
    for k,v in sorted(calls.items(),key=lambda i:-max(i[1])[0])[:14]: print('  ',k,'n',len(v),'max',sorted(v)[-3:])
