"""usage: tip.py <log directory> <step,...>  runs the covered raise test after each step"""
import subprocess, sys
from pathlib import Path
S = Path(sys.argv[1]); S.mkdir(parents=True, exist_ok=True)
BR = './apps/engine/test/browsers.ts'
STEPS = {
    'nothing': [],
    'dies': ['bun', 'test', '--timeout', '120000', BR, '-t', 'a Chrome that dies with the window of a'],
    'held': ['bun', 'test', '--timeout', '120000', BR, '-t', 'a held file among'],
    'lost': ['bun', 'test', '--timeout', '120000', BR, '-t', 'a scope that closes before|a tab of a that is'],
    **{name: ['bun', 'apps/engine/probe/tip.ts', name] for name in ('once', 'twice', 'allow', 'input')},
}
def call(command): return subprocess.run(command, capture_output=True, text=True, encoding='utf-8', errors='replace')
for name in sys.argv[2].split(','):
    did = call(STEPS[name]) if STEPS[name] else None
    for n in range(2):
        r = call(['bun', 'test', '--timeout', '120000', BR, '-t', 'raise brings the window of a that is behind the window of b'])
        line = f"{name} {'' if did is None else did.returncode} {'' if did is None else did.stdout.strip()[:200]} | covered {n} {'pass' if r.returncode == 0 else 'fail'} | {call(['bun', 'apps/engine/probe/front.ts']).stdout.strip()}"
        print(line, flush=True)
        with open(S / 'tip.log', 'a', encoding='utf-8') as log: log.write(line + '\n' + (r.stdout + r.stderr if r.returncode else '') + '\n')
