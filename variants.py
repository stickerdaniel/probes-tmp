import json, statistics as st, sys
runs = json.load(open(sys.argv[1])); med = st.median
A = 'https://avatars.githubusercontent.com/u/63877413?v=4&size=48'; I = 'https://api.github.com/repos/stickerdaniel/sosie-canary/issues/3'; U = 'https://api.github.com/users/stickerdaniel'; M = 'https://api.github.com/markdown'
g = {}
def add(k, v): g.setdefault(k, []).append(v)
for r in runs:
    s = {n: (a, b) for n, a, b in r['spans']}; e = lambda k: s[k][1]; d = lambda k: s[k][1] - s[k][0]
    i, u, m = e('request ' + I), e('request ' + U), e('request ' + M); end = max(i, u, m); av = d('request ' + A); setup = d('connect ' + A) + d('dns ' + A); now = end + av
    add('issue answer', i); add('user answer', u); add('markdown answer', m)
    known = max(i, u)
    add('saves: avatar after both answers', now - max(end, known + av))
    add('saves: connection after the issue answer, avatar after both', now - max(end, max(i + setup, known) + av - setup))
    add('saves: connection after the issue answer, avatar after the batch', now - (max(i + setup, end) + av - setup))
    add('saves: connection at the start, avatar after both answers', now - max(end, known + av - setup))
    add('saves: connection at the start, avatar after the batch', setup)
for k, v in g.items(): print(f'{k:<66} p50 {med(v):6.1f} min {min(v):6.1f} max {max(v):6.1f}')
