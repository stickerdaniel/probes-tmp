import json,re,statistics as s,sys
rows=[json.loads(m[1]) for m in (re.search(r'STEP (\{.*\})',l) for l in open(sys.argv[1])) if m]
names=dict(opened='open the page',frames='one frame',settled='settle',menu='click on More',dialog='open the dialog',list='focus to Disconnected, Playwright',listText='focus to Disconnected, page',listFrame='and drawn',confirm='click to Removing, Playwright',confirmText='click to Removing, page',confirmFrame='and drawn')
for b in ('webkit','chromium'):
    r=[x for x in rows if x['browserName']==b]; print('##',b,len(r))
    for k,n in names.items():
        v=[x[k] for x in r]
        if v: print(f'{n:36} median {s.median(v):8.1f} ms  max {max(v):8.1f} ms')
