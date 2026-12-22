"""usage: raise.py <checkout> <log directory> [fresh]  runs the popup case and the case with b in front on a fresh Windows session and after chrome.exe ran twice on one profile, each with its fault"""
import re, subprocess, sys
from pathlib import Path
source = (Path(__file__).parent / 'faults.py').read_text(encoding='utf-8')
scope = {}
exec(source[:source.index('def run(')], scope)
W, S, F, BR = scope['W'], scope['S'], scope['F'], scope['BR']
tests = W / 'apps/engine/test/browsers.ts'
raw = tests.read_bytes()
skip = 'test.skipIf(process.platform === "win32" && hidden !== "minimized")('
text = raw.decode().replace('\r\n', '\n')
assert text.count(skip) == 1
tests.write_bytes(text.replace(skip, 'test(').encode())
bad = []
def run(name, test, red=False):
    r = subprocess.run(['bun', 'test', '--timeout', '120000', BR, '-t', test], cwd=W, capture_output=True, text=True, encoding='utf-8', errors='replace')
    out = r.stdout + r.stderr
    (S / f'{name}.log').write_text(out, encoding='utf-8')
    print(name, 'pass' if r.returncode == 0 else 'fail', *[x[:200].encode('ascii', 'replace').decode() for x in out.splitlines() if x.startswith(('+ ', '- '))], sep=' | ', flush=True)
    if (r.returncode != 0) != red or re.search('did not happen within|timed out', out): bad.append(name)
COVERED = 'raise brings the window of a that is behind the window of b'
try:
    for state in sys.argv[3:] or ('fresh', 'twice'):
        if state == 'twice': print(subprocess.run(['bun', 'apps/engine/probe/tip.ts', 'twice'], cwd=W, capture_output=True, text=True).stdout.strip(), flush=True)
        run(f'{state}-covered-before', COVERED)
        for fault in ('f-raise-main', 'f-read-raises'):
            edits, test = F[fault]
            run(f'{state}-{fault}-without', test)
            kept = {f: (W / f).read_bytes() for f, _, _ in edits}
            try:
                for f, a, b in edits:
                    now = (W / f).read_bytes().decode().replace('\r\n', '\n')
                    assert now.count(a) == 1, (fault, now.count(a), a)
                    (W / f).write_bytes(now.replace(a, b).encode())
                run(f'{state}-{fault}', test, True)
            finally:
                for f, before in kept.items(): (W / f).write_bytes(before)
        run(f'{state}-covered-after', COVERED)
finally:
    tests.write_bytes(raw)
print('unexpected:', bad or 'none')
sys.exit(bool(bad and sys.argv[3:] == ['fresh']))
