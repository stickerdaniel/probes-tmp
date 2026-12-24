import json,re,subprocess,os,sys
P=os.path.abspath('../probe/p'); l=sys.argv[1]; O=os.path.abspath('../out'); os.makedirs(O,exist_ok=True)
sh=lambda c,**k: subprocess.run(c,shell=True,check=True,**k)
if l!='base': sh(f'git apply {P}/{l}.patch')
pools=os.path.exists('crates/sosie-core/tests/common/pools.rs')
if not pools:
    for f in ('comment','markdown','review_page'):
        p=f'crates/sosie-core/tests/{f}.rs'; s=open(p).read(); s,n=re.subn(r'"worst": sorted\.iter\(\)\.take\(\d+\)','"worst": sorted.iter()',s); assert n==1,(f,n); open(p,'w').write(s)
    p='crates/sosie-core/tests/pixel_parity.rs'; s=open(p).read(); a='"captures": captures.len(),'; assert s.count(a)==1; open(p,'w').write(s.replace(a,a+' "worst": captures.iter().map(|(k, r)| json!({"case": k, "gate": r})).collect::<Vec<_>>(),'))
env=dict(os.environ)
for t in ('comment','markdown','review_page','pixel_parity'):
    env['SOSIE_DUMP']=f'{O}/dump/{t}'; os.makedirs(env['SOSIE_DUMP'],exist_ok=True)
    r=subprocess.run(f'cargo test --release --locked -p sosie-core --no-fail-fast --test {t} -- --nocapture',shell=True,capture_output=True,text=True,env=env)
    open(f'{O}/{t}.log','w').write(r.stdout+r.stderr)
    failed=sorted(set(re.findall(r'test (\S+) \.\.\. FAILED',r.stdout)))
    print(t,r.returncode,failed)
    if r.returncode: print(r.stderr[-6000:])
now={}
for f in ('comment','markdown','review','pixels'):
    j=json.load(open(f'target/parity/{f}.json'))
    for k,v in (j['captures'].items() if pools else [(c['case'],c['gate']) for c in j['worst']]): now[f+':'+k]=v
json.dump(now,open(f'{O}/{l}.json','w')); print(l,len(now),sum(now.values()))
