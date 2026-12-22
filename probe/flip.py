"""usage: flip.py <log directory>  runs the covered raise test first alone, then after each other test of the window"""
import re, subprocess, sys
from pathlib import Path
S = Path(sys.argv[1]); S.mkdir(parents=True, exist_ok=True)
BR = './apps/engine/test/browsers.ts'
COVERED = 'raise brings the window of a that is behind the window of b'
OTHERS = [COVERED, 'raise brings the window of a that is minimized', 'raise brings the sign-in popup', 'a read of a and a read of b leave', 'shows one window of a', 'a sign-in in the window of a, which', 'a page in the window of a opens its sign-in as a popup', 'a person who signs in and closes the window', 'a sign-in without expiry in the window of a lasts after the person', 'a second tab that was open', 'a second Chrome profile that the person', 'a held file among', 'a Chrome that dies with the window of a']
def front():
    return subprocess.run(['bun', 'apps/engine/probe/front.ts'], capture_output=True, text=True).stdout.strip()
def run(name):
    r = subprocess.run(['bun', 'test', '--timeout', '120000', BR, '-t', name], capture_output=True, text=True, encoding='utf-8', errors='replace')
    out = r.stdout + r.stderr
    with open(S / 'flip-tests.log', 'a', encoding='utf-8') as log: log.write(f'##### {name}\n{out}\n')
    return 'pass' if r.returncode == 0 else 'fail'
def step(what, name):
    before = front(); result = run(name)
    line = f'{what} | {result} | {name[:62]} | before {before} | after {front()}'
    print(line, flush=True)
    with open(S / 'flip.log', 'a', encoding='utf-8') as log: log.write(line + '\n')
step('first', COVERED)
for other in OTHERS:
    step('other', other)
    step('covered', COVERED)
