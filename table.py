import collections, json, os, secrets, statistics, subprocess, sys, tempfile, time
exe, n, out = sys.argv[1], int(sys.argv[2]), sys.argv[3]
env = dict(os.environ); env['GH_TOKEN'] = subprocess.run(['gh', 'auth', 'token'], capture_output=True, text=True).stdout.strip()
runs = []
with tempfile.TemporaryDirectory(dir='.') as tmp:
    env['SOSIE_TIMES'] = os.path.join(tmp, 't.json')
    for i in range(n + 1):
        k = secrets.token_hex(6); p = os.path.join(tmp, 'b.md')
        open(p, 'w').write(f'Run {k} changes this:\n\n```rust\nfn run_{k}() -> u32 {{\n    let seed = "{k}";\n    seed.len() as u32\n}}\n```\n')
        t = time.perf_counter()
        r = subprocess.run([exe, 'preview', p, '--repo', 'stickerdaniel/sosie-canary', '--issue', '3', '--login', 'stickerdaniel', '--author-association', 'OWNER', '--out', os.path.join(tmp, 'x')], env=env, capture_output=True, text=True)
        wall = (time.perf_counter() - t) * 1000
        if r.returncode: sys.exit(f'exit {r.returncode} {r.stderr[:300]}')
        rows = json.load(open(env['SOSIE_TIMES']))
        if i: runs.append({'wall': wall, 'spans': rows, 'load': os.getloadavg()[0]})
        time.sleep(0.4)
json.dump(runs, open(out, 'w'))
def short(name):
    for a, b in (('https://api.github.com/repos/stickerdaniel/sosie-canary/issues/3', 'issue'), ('https://api.github.com/users/stickerdaniel', 'user'), ('https://api.github.com/markdown', 'markdown')): name = name.replace(a, b)
    return 'avatar'.join(name.split('https://avatars.githubusercontent.com/u/63877413?v=4&size=48'))
d = collections.defaultdict(list); first = collections.defaultdict(list)
for r in runs:
    s = {short(a): (b, c) for a, b, c in r['spans']}
    for k, (a, b) in s.items(): d[k].append(b - a); first[k].append(a)
    batch = max(s['request ' + k][1] for k in ('issue', 'user', 'markdown')); d['= batch'].append(batch - min(s['request ' + k][0] for k in ('issue', 'user', 'markdown')))
    d['= draw'].append(max(s['encode light'][1], s['encode dark'][1]) - min(s['layout light'][0], s['layout dark'][0]))
    d['= start and exit'].append(r['wall'] - (s['main'][1] - s['main'][0])); d['= wall'].append(r['wall'])
    d['= slowest is ' + max(('issue', 'user', 'markdown'), key=lambda k: s['request ' + k][1])].append(0)
for k in sorted(d, key=lambda k: (statistics.median(first[k]) if k in first else 1e9, k)):
    v = sorted(d[k]); print(f'{k:22} from {statistics.median(first[k]) if k in first else 0:7.1f}  p50 {statistics.median(v):7.1f}  min {v[0]:7.1f}  max {v[-1]:7.1f}  n={len(v)}')
print(f"load {min(r['load'] for r in runs):.0f} to {max(r['load'] for r in runs):.0f}")
