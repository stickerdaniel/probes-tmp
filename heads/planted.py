import subprocess, sys, time
faults_file, share, *command = sys.argv[1:]
own, of = map(int, share.split('/'))
names = {}
exec(open(faults_file, encoding='utf-8').read(), names)
def run():
    began = time.time()
    try:
        done = subprocess.run(command, stdin=subprocess.DEVNULL, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=600)
        out = done.stdout + done.stderr
        return done.returncode, [line for line in out.splitlines() if line.startswith('(fail)') or 'error:' in line][:3], out, time.time() - began
    except subprocess.TimeoutExpired:
        return 'late', [], '', time.time() - began
code, _, out, took = run()
print(f'BASE exit {code} in {took:.0f} s', flush=True)
if code != 0:
    print(out[-6000:]); sys.exit(1)
missed = 0
for index, (name, (path, before, after, *_)) in enumerate(names['F'].items()):
    if index % of != own - 1: continue
    text = open(path, encoding='utf-8', newline='').read()
    if text.count(before) != 1:
        print(f'FAULT stale ({text.count(before)}): {name}', flush=True); missed += 1; continue
    open(path, 'w', encoding='utf-8', newline='').write(text.replace(before, after))
    code, why, _, took = run()
    open(path, 'w', encoding='utf-8', newline='').write(text)
    missed += code == 0
    print(f"FAULT {'MISSED' if code == 0 else 'noticed' if code != 'late' else 'late'} in {took:.0f} s: {name} | {' | '.join(why)[:300]}", flush=True)
print(f'DONE {missed} missed')
sys.exit(1 if missed else 0)
