import os, re, subprocess, sys

os.chdir(os.environ.get("REPO", os.getcwd()))
dry = "--dry" in sys.argv
C = "packages/actions/client.ts"
R = "packages/contracts/errors.ts"
T = "bun test --timeout 60000 ./packages/actions/client.test.ts ./packages/contracts/errors.test.ts ./api/actions.test.ts"
A = "packages/contracts/account-data.ts"
KNOWN = "    if (Result.isSuccess(Schema.decodeUnknownResult(codec, strict)(message.exit))) return Effect.succeed(message);\n"
UNREAD = "Effect.as(Effect.logWarning(`This copy of OwnMCP cannot read the answer of ${rpc._tag}.`), "
KIND = 'effectOf(rpc) === "read" ? unreadable : lost'
RUN = 'message._tag === "Exit" ? Effect.flatMap(read(message), deliver) : deliver(message)'
SEND = 'send: (clientId, request, transferables) => (request._tag === "Request" ? '
IMPORT = "type RpcClientError, "
WRONG = 'new RpcClientError.RpcClientError({ reason: new RpcClientError.RpcClientDefect({ message: "unread", cause: undefined }) })'

faults = {
    "a-new-field-is-refused": [(C, 'const tolerant = { onExcessProperty: "ignore" }', 'const tolerant = { onExcessProperty: "error" }')],
    "an-unread-answer-to-a-read-is-unknown": [(C, KIND, 'effectOf(rpc) === "read" ? lost : lost')],
    "an-unread-answer-to-a-write-is-no-longer-unknown": [(C, KIND, 'effectOf(rpc) === "read" ? unreadable : unreadable')],
    "an-unread-answer-ends-every-call": [
        (C, IMPORT, "RpcClientError, "),
        (C, RUN, 'message._tag === "Exit" ? Effect.flatMap(read(message), (kept) => (JSON.stringify(kept.exit).includes("AnswerUnreadable") ? deliver({ _tag: "ClientProtocolError", error: ' + WRONG + " }) : deliver(kept))) : deliver(message)"),
    ],
    "an-unread-answer-ends-the-connection": [
        (C, IMPORT, "RpcClientError, "),
        (C, "  const read = (message: RpcMessage.ResponseExitEncoded)", "  let broken = false;\n  const read = (message: RpcMessage.ResponseExitEncoded)"),
        (C, UNREAD, UNREAD.replace("Effect.logWarning(", "Effect.andThen(Effect.sync(() => void (broken = true)), Effect.logWarning(").replace(".`), ", ".`)), ")),
        (C, SEND, SEND.replace('(request._tag === "Request" ? ', 'broken ? Effect.fail(' + WRONG + ') : (request._tag === "Request" ? ')),
    ],
    "a-known-answer-is-read-tolerantly-too": [(C, KNOWN, "")],
    "the-log-names-the-values": [(C, "unknownFields(value, known[name]) : [name]", "unknownFields(value, known[name]) : [`${name}=${String(value)}`]")],
    "unknown-fields-leave-no-line": [(C, "Effect.as(Effect.logWarning(`This copy of OwnMCP does not know", "Effect.as(Effect.logDebug(`This copy of OwnMCP does not know")],
    "an-unread-answer-leaves-no-line": [(C, UNREAD, UNREAD.replace("logWarning", "logDebug"))],
    "an-answer-gets-a-smaller-form-first": [(A, 'Schema.Literals(["erased", "retained"])', 'Schema.Literals(["erased", "retained", "held"])')],
    "the-new-error-sends-to-the-journal": [(R, 'Quit OwnMCP and open it again.", next: askTheUser }', 'Quit OwnMCP and open it again.", next: checkOutcome }')],
}


def sh(cmd):
    return subprocess.run(cmd, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace")


def read(path):
    return open(path, encoding="utf-8", newline="").read()


def write(path, text):
    open(path, "w", encoding="utf-8", newline="").write(text)


wrong = [(name, path, read(path).count(old)) for name, edits in faults.items() for path, old, _ in edits if read(path).count(old) != 1]
if wrong:
    print("These faults do not hit exactly one place:", wrong)
    sys.exit(1)
if dry:
    print(f"{len(faults)} faults, each hits one place")
    sys.exit(0)


def red(output):
    return sorted(set(re.findall(r"^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$", output, re.M)))


control = sh(T)
print("control", control.returncode, red(control.stdout + control.stderr), flush=True)
missed = [] if control.returncode == 0 else ["control"]
for name, edits in faults.items():
    before = {path: read(path) for path, _, _ in edits}
    for path, old, new in edits:
        write(path, read(path).replace(old, new))
    run = sh(T)
    for path, text in before.items():
        write(path, text)
    tests = red(run.stdout + run.stderr)
    print(f"{name}: exit {run.returncode}, {len(tests)} red", *[f"\n    {test}" for test in tests], flush=True)
    if run.returncode == 0 or not tests:
        missed.append(name)
        print((run.stdout + run.stderr)[-3000:], flush=True)
print("missed:", missed)
sys.exit(1 if missed else 0)
