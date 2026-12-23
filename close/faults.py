import os, re, subprocess, sys

LEASE = "apps/engine/src/lease.ts"
LINE = '          if ((yield* Effect.retry(pagesOf(chrome), pagesAskedAgain)).length === 0) return yield* end("personClosed");\n'
FAULTS = {
    "one-question-for-each-event": '          const pages = yield* Effect.option(pagesOf(chrome));\n          if (Option.isSome(pages) && pages.value.length === 0) return yield* end("personClosed");\n',
    "no-answer-counts-as-no-page": '          if ((yield* Effect.orElseSucceed(pagesOf(chrome), () => [])).length === 0) return yield* end("personClosed");\n',
}
T = 'bun test --timeout 120000 ./apps/engine/test/browsers.ts -t "answers the question for"'
text = open(LEASE, encoding="utf-8", newline="").read()
assert text.count(LINE) == 1

def run():
    done = subprocess.run(T, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace")
    output = done.stdout + done.stderr
    return done.returncode, sorted(set(re.findall(r"^\(fail\) (.*?)(?: \[[\d.]+m?s\])?\r?$", output, re.M))), output

code, red, output = run()
print("control", code, red, flush=True)
missed = [] if code == 0 else ["control"]
if code != 0:
    print(output[-3000:])
for name, new in FAULTS.items():
    open(LEASE, "w", encoding="utf-8", newline="").write(text.replace(LINE, new))
    code, red, output = run()
    print(f"{name}: exit {code}, {len(red)} red", *[f"\n    {test}" for test in red], flush=True)
    if code == 0 or not red:
        missed.append(name)
        print(output[-2500:], flush=True)
open(LEASE, "w", encoding="utf-8", newline="").write(text)
print("missed:", missed)
sys.exit(1 if missed else 0)
