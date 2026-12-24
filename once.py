import json,glob,collections,re
g=collections.OrderedDict()
for f in sorted(glob.glob('run14/front-after/once-*.json')):
    d=json.load(open(f)); eng=[l for e in d if 'engineLines' in e for x in e['engineLines'] for l in x]
    st=next((l for l in eng if l['kind']=='start'),None); u=next((l['at'] for l in eng if l['kind']=='user32'),None)
    for x in d:
        if 'missing' in x: print('MISSING',f,x['missing'])
        if 'row' not in x: continue
        click=next((e['at'] for e in x['events'] if e['kind']=='click'),None)
        fr=[(i['at'],i.get('answered')) for i in x['ipc'] if i['command']=='engine_front']
        loaded=bool(u and click and u<click)
        t=x['third']; m='user32' if 'user32' in f else 'today'; asks=f.split('/')[-1].split('-')[2]
        order=(t['at']-fr[0][1]) if fr and 'at' in t and fr[0][1] else None
        g.setdefault((m,asks,x['row'].split()[0]),[]).append(dict(f=f,n=x['round'],loaded=loaded,allow=x['appAllowed'],third=t['everInFront'],ans=t['answered'],order=order,end=x['front'],inF=x['inFront'],seen=x['seen'],clicks=x['clicks'],starts=x['starts'],win=x['windows'],u=u and click and u-click))
for k,h in g.items():
    n=len(h); c=lambda q:sum(1 for x in h if q(x))
    print(k,'n',n,'| click+start',c(lambda x:x['clicks']==1 and x['starts']==1),'| right given',c(lambda x:any(' 1 ' in a for a in x['allow'])),'| user32 before click',c(lambda x:x['loaded']),'| third front',c(lambda x:x['third']),'| sign-in seen front',c(lambda x:any(s['front']=='sign-in window' for s in x['seen'])),'| at end',collections.Counter(x['end'] for x in h),'| ask after grant',(min([x['order'] for x in h if x['order'] is not None],default=None),max([x['order'] for x in h if x['order'] is not None],default=None)),'| user32 after click',sorted(x['u'] for x in h if x['u'])[-1:] )
for x in g[('today','100','first')][:2]+g[('today','always','first')][:1]: print(x)
