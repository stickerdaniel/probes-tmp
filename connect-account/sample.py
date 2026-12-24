import os,sys,time,glob
root=int(sys.argv[1]); out=open(sys.argv[2],'w',buffering=1); last={}
def kids():
    par={}
    for p in os.listdir('/proc'):
        if p.isdigit():
            try: par[int(p)]=int(open(f'/proc/{p}/stat').read().rsplit(')',1)[1].split()[1])
            except (OSError,IndexError): pass
    mine={root}; grew=True
    while grew:
        new={p for p,q in par.items() if q in mine and p not in mine}; grew=bool(new); mine|=new
    return mine-{os.getpid()}
t=time.time()
while os.path.exists(f'/proc/{root}'):
    run=wait=0; swap=0; by={}
    for p in kids():
        try:
            name=open(f'/proc/{p}/comm').read().strip()
            for f in os.listdir(f'/proc/{p}/task'):
                r,w,_=map(int,open(f'/proc/{p}/task/{f}/schedstat').read().split()); a,b=last.get(f,(0,0)); last[f]=(r,w)
                run+=r-a; wait+=w-b; by[name]=by.get(name,0)+r-a
            for l in open(f'/proc/{p}/status'):
                if l.startswith('VmSwap'): swap+=int(l.split()[1])
        except (OSError,ValueError): pass
    n=time.time(); d=(n-t)*1e9 or 1; t=n
    top=' '.join(f'{k}={v/d:.1f}' for k,v in sorted(by.items(),key=lambda x:-x[1])[:3])
    psi=open('/proc/pressure/cpu').read().split()[1][6:]; mem=open('/proc/pressure/memory').read().split()[1][6:]
    out.write(f'{n:.1f}\t{run/d:.1f}\t{wait/d:.1f}\t{swap//1024}\t{psi}\t{mem}\t{open("/proc/loadavg").read().split()[0]}\t{top}\n')
    time.sleep(2)
