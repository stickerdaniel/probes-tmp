import json,datetime,sys
D=sys.argv[1]+'/'
S=[l.rstrip('\n').split('\t') for l in open(D+'sample.txt')]
for i in range(1,7):
    v=[]
    def walk(s):
        for x in s.get('suites',[]): walk(x)
        for sp in s.get('specs',[]):
            for t in sp['tests']:
                for r in t['results']: v.append((datetime.datetime.fromisoformat(r['startTime'].replace('Z','+00:00')).timestamp(),r['duration']/1000,r['status'],sp['line']))
    try: walk(json.load(open(f'{D}alt{i}.json')))
    except (OSError,ValueError) as e: print(i,'no report',e); continue
    v.sort(); a=v[0][0]; e=max(x[0]+x[1] for x in v)
    print(f'## round {i} {"sign-in" if i%2 else "views"}: {len(v)} tests, {e-a:.0f} s, not passed {[x[3] for x in v if x[2]!="passed"]}')
    print('  from  tests  mean s | cores used  cores waited for  swap MB  cpu-psi mem-psi load | biggest')
    w=a
    while w<e:
        x=[t[1] for t in v if w<=t[0]<w+20]; r=[l for l in S if w<=float(l[0])<w+20]; m=lambda k:sum(float(l[k]) for l in r)/max(1,len(r))
        print(f'  {w-a:4.0f}  {len(x):5}  {sum(x)/max(1,len(x)):6.1f} | {m(1):10.1f}  {m(2):16.1f}  {m(3):7.0f}  {m(4):7.1f} {m(5):7.1f} {m(6):4.0f} | {r[len(r)//2][7] if r else ""}'); w+=20
