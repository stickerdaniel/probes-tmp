import json,glob,collections,statistics as s
for m in '123':
    D=f'run15/front-starts-{m}'; load=lambda p:[json.loads(l) for l in open(p)] if glob.glob(p) else []
    disk={d:[x for x in load(f'{D}/disk-{d}.jsonl') if 'ms' in x] for d in 'cd'}
    n=0;w=[];no=[];fail=0;first=None
    for f in glob.glob(f'{D}/starts-*.json'):
        x=[y for y in json.load(open(f)) if 'row' in y]
        if not x: fail+=1; continue
        n+=1; v=(x[0]['windows'] or [None])[0]; r=x[0]['round']
        if r==1: first=v
        (w.append((v,r)) if v else no.append((r,x[0]['title'],len(x))))
    print(f'== machine {m}: starts {n} fail {fail} first {first} median {s.median([a for a,_ in w] or [0])} max {sorted(w)[-4:]} no window {no}')
    for d in 'cd': print('  disk',d,'writes >=100ms',len(disk[d]),'>=1s',sum(x['ms']>=1000 for x in disk[d]),'max',max([x['ms'] for x in disk[d]],default=0))
    st=[x for x in load(f'{D}/stalls.jsonl') if x['kind']=='stall']
    print('  stalls>=0.7s',len(st),'>=1.5',sum(x['ms']>=1500 for x in st),'>=3',sum(x['ms']>=3000 for x in st),'>=10',sum(x['ms']>=10000 for x in st))
    for x in sorted(st,key=lambda x:-x['ms'])[:14]:
        a,b=x['from'],x['from']+x['ms']
        ov=[(q['at']-a,q['ms']) for q in disk['c'] if q['at']<b and q['at']+q['ms']>a]; od=[(q['at']-a,q['ms']) for q in disk['d'] if q['at']<b and q['at']+q['ms']>a]
        print('   ',x['ms'],x['how'][11:],'|',x['call'][-70:],'| dumps',[(q['gap'],q['ms'],q['name']) for q in x['dumps']][:3],'| C',ov[:8],'| D',od[:3])
