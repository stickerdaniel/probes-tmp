import json,subprocess,sys,os
from PIL import Image
import numpy as np
S=sys.argv[1]; OUT=sys.argv[4]; os.makedirs(OUT,exist_ok=True)
cases=[c for c in json.load(open(sys.argv[2] if len(sys.argv)>2 else '/tmp/sosie-b2/cases.json'))]
src=sys.argv[3] if len(sys.argv)>3 else '/tmp/sosie-b2/out'
def gate(a,b,tol,slack):
    h,w,_=a.shape; ok=np.zeros((h,w),bool)
    for dy in range(-slack,slack+1):
        for dx in range(-slack,slack+1):
            ys=slice(max(0,-dy),min(h,h-dy)); xs=slice(max(0,-dx),min(w,w-dx))
            yt=slice(max(0,dy),min(h,h+dy)); xt=slice(max(0,dx),min(w,w+dx))
            ok[ys,xs]|=(np.abs(a[ys,xs].astype(int)-b[yt,xt].astype(int)).max(-1)<=tol)
    return ~ok
for d in sorted(os.listdir(src)):
    surf,theme,width=d.split('-')
    for c in cases:
        g=json.load(open(f'{src}/{d}/{c["key"]}.json')); box=g['box']
        page='issue' if surf=='issue' else 'pull'
        inp={"kind":"markdown","page":page,"body":{"origin":"posted","html":c['html']}}
        r=subprocess.run([S,'render','-',f'{OUT}/{d}-{c["key"]}','--width',str(int(box['w'])),'--format','png','--allow-fallback'],input=json.dumps(inp),capture_output=True,text=True)
        if r.returncode: print(d,c['key'],r.stderr[:300]); continue
        a=np.array(Image.open(f'{OUT}/{d}-{c["key"]}-{theme}.png').convert('RGB')); b=np.array(Image.open(f'{src}/{d}/{c["key"]}.png').convert('RGB'))
        note=r.stderr.strip().replace('\n','; ')[:160]
        if a.shape!=b.shape: print(f'{d:24} {c["key"]:11} SIZE {a.shape} {b.shape} {note}'); 
        h=min(a.shape[0],b.shape[0]); a,b=a[:h],b[:h]
        m=gate(a,b,8,1); s=gate(a,b,2,0)
        ys,xs=np.nonzero(m); where=f'rows {ys.min()}-{ys.max()} cols {xs.min()}-{xs.max()}' if len(ys) else ''
        print(f'{d:24} {c["key"]:11} gate {100*m.mean():.3f} strict {100*s.mean():.3f} frac {box["y"]%1:.3f} {where} {note}')
