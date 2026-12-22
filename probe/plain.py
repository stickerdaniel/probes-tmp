"""usage: plain.py <log directory> <rounds>  repeats the tests in which Chrome alone reads and no window ever opens, and records the step, the age and the time of every stop"""
import os, subprocess, sys
from collections import Counter
from pathlib import Path
S = Path(sys.argv[1]).resolve(); S.mkdir(parents=True, exist_ok=True)
BR, V = Path('apps/engine/test/browsers.ts'), Path('packages/browser/supervisor.ts')
raw = V.read_bytes()
source = Path(__file__).parent.joinpath('hang.py').read_text()
(S / 'windows.swift').write_text(source.split("swift = '''")[1].split("'''")[0].replace('\\\\', '\\'))
subprocess.run(['swiftc', str(S / 'windows.swift'), '-o', '/tmp/signin-windows'], check=True)
STOP = 'const result = yield* stopBrowser(launched, profileReleased(layout));'
LAUNCH = 'const launched = yield* launch('
NEW = '''const began = Date.now();
        const slow = setTimeout(() => {
          const to = (name: string) => `${process.env["HANG_OUT"]}/slow-${began}-${name}`;
          const script = `tell application "System Events" to tell (first process whose unix id is ${launched.pid}) to get {name, subrole, value of static texts, name of buttons} of windows`;
          Bun.spawn(["sudo", "sample", String(launched.pid), "2", "-file", to("sample.txt")]);
          Bun.spawn(["screencapture", "-x", to("screen.png")]);
          Bun.spawn(["/tmp/signin-windows"], { stdout: Bun.file(to("windows.txt")) });
          Bun.spawn(["osascript", "-e", script], { stdout: Bun.file(to("alert.txt")), stderr: Bun.file(to("alert-error.txt")) });
        }, 2_000);
        const result = yield* stopBrowser(launched, profileReleased(layout));
        clearTimeout(slow);
        console.log("RECORD", began, "stop", result.step, result.resolved, "age", began - bornAt, "took", Date.now() - began, layout.profile);'''
text = raw.decode()
for part in (STOP, LAUNCH): assert text.count(part) == 1, part
steps, firsts, slowest = Counter(), Counter(), 0
try:
    V.write_text(text.replace(STOP, NEW).replace(LAUNCH, 'const bornAt = Date.now();\n    ' + LAUNCH))
    for n in range(int(sys.argv[2])):
        r = subprocess.run(['bun', 'test', '--timeout', '120000', f'./{BR}', '-t', 'a signed-in account (across|whose)'], capture_output=True, text=True, env={**os.environ, 'HANG_OUT': str(S)})
        out = r.stdout + r.stderr
        with open(S / 'plain.log', 'a') as log: log.write(f'##### {n}\n{out}\n')
        stops = [x.split() for x in out.splitlines() if x.startswith('RECORD')]
        if not stops: raise SystemExit(f'round {n} recorded no stop:\n{out[:1500]}')
        seen = set()
        for _, _, _, step, resolved, _, age, _, took, profile in stops:
            place = 'later' if profile in seen else 'first'
            seen.add(profile)
            steps[step] += 1; firsts[f'{place} step {step}'] += 1; slowest = max(slowest, int(took))
            if step != '1' or resolved != 'true': print('NOT STEP 1', n, step, resolved, 'age', age, 'took', took, place, flush=True)
        print(n, 'exit', r.returncode, *[f'{s[3]}:{s[6]}:{s[8]}' for s in stops], flush=True)
        if r.returncode: print('\n'.join(x for x in out.splitlines() if x.startswith(('(fail)', '+ ', '- ', 'error:'))), flush=True)
finally:
    V.write_bytes(raw)
    print('steps', dict(steps), 'on the profile', dict(firsts), 'slowest', slowest, 'ms', flush=True)
