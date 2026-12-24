import json,os,re,subprocess
P=os.path.abspath('../probe/p'); sh=lambda c: subprocess.run(c,shell=True,check=True)
M='crates/sosie-core/src/github/markdown.rs'; F=json.load(open(f'{P}/faults.json')); last=None
for name,level,tests,edits in F:
    if level!=last: sh('git reset -q --hard; git clean -fdq -e target'); sh(f'git apply {P}/{level}.patch'); sh('git add -A'); last=level
    else: sh('git checkout -q -- .')
    for p,a,b in edits:
        s=open(p).read(); assert s.count(a)==1,(name,p,a,s.count(a)); open(p,'w').write(s.replace(a,b))
    r=subprocess.run('cargo test --release --locked -p sosie-core --no-fail-fast '+tests,shell=True,capture_output=True,text=True)
    out=r.stdout+r.stderr; failed=sorted(set(re.findall(r'test (\S+) \.\.\. FAILED',out)))
    why=[l.strip()[:170] for l in out.splitlines() if re.search(r'boxes above|pixels off|left: |levels off|^\s+"\w+-\d+/|^error|% of |strong pixels',l)][:5]
    print(f'== {name} [{level}]: {"CAUGHT" if failed else "MISSED"} {failed} {why}',flush=True)
