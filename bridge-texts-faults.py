"""usage: texts-faults.py <checkout> [<checkout> ...]   one fault at a time in each checkout, the checkouts side by side"""
import os, pathlib, queue, subprocess, sys, threading
P, R, S = "scripts/bridge-conformance-files.ts", "scripts/bridge-conformance.ts", "packages/bridge-sdk/capabilities.ts"
FILES, SDK = "./scripts/bridge-conformance-files.test.ts", "./packages/bridge-sdk/capabilities.test.ts"
TEXT, TYPE = "a text or a file", "keeps no type of a file"
FAULTS = [
    ("the check sends a text beside each file", P, '(takesTextWithFile ? said : "")', "(takesTextWithFile ? said : said)", FILES, TEXT),
    ("an ended upload has a text", "scripts/bridge-conformance-end.ts", "content: { text: besideAFile(asked, text), files", "content: { text, files", FILES, TEXT),
    ("an upload in a call has a text", "scripts/bridge-conformance-calls.ts", "content: { text: besideAFile(asked, text), files", "content: { text, files", FILES, TEXT),
    ("the field may be false", S, "fileWithoutText: Schema.optionalKey(Schema.Literal(true))", "fileWithoutText: Schema.optionalKey(Schema.Boolean)", SDK, ""),
    ("the new probe runs for every bridge", P, "=> limits?.fileWithoutText === true;", "=> limits !== undefined;", FILES, TEXT),
    ("the new probe runs for no bridge", R, "probes.filter(({ applies }) => applies?.(capabilities) !== false)", "probes.filter(({ applies }) => applies === undefined)", FILES, TEXT),
    ("each reason of the refusal passes", P, '(isAnswered(answer, "Rejected") && !isInvalid ? ', '(isAnswered(answer, "Rejected") && isInvalid ? ', FILES, TEXT),
    ("a file may be read before the refusal", P, "...(readings === 0 ? [] :", "...(readings >= 0 ? [] :", FILES, TEXT),
    ("a refused post may be sent", P, "      ...wrongCount(asked, 0, when),\n      ...(readings", "      ...(readings", FILES, TEXT),
    ("the type is always compared", R, 'candidate.without?.includes("file types") !== true', "candidate.without?.length !== -1", FILES, TYPE),
    ("the type is never compared", P, "(keepsFileType || write?.files === undefined ? write", "(write?.files === undefined ? write", FILES, TYPE),
    ("the report hides what it leaves out", P, "asked.keepsFileType ? [] : [withoutFileType]", "asked.keepsFileType ? [] : []", FILES, TYPE),
    ("the name is left out too", P, "({ contentType: _, ...kept }) => kept", "({ contentType: _, name: __, ...kept }) => kept", FILES, TYPE),
]
jobs = queue.Queue()
for fault in FAULTS: jobs.put(fault)
result, shown = {}, {}
def work(root):
    while True:
        try: name, file, old, new, test, only = jobs.get_nowait()
        except queue.Empty: return
        path = pathlib.Path(root, file); source = path.read_text()
        if source.count(old) != 1: result[name] = f"NO SINGLE MATCH ({source.count(old)})"; continue
        try:
            path.write_text(source.replace(old, new))
            done = subprocess.run(["bun", "test", "--timeout", "60000", test, *(["-t", only] if only else [])], cwd=root, capture_output=True, text=True, env={**os.environ, "CLAUDECODE": ""}, timeout=300)
        finally: path.write_text(source)
        text = done.stdout + done.stderr
        result[name] = "red" if done.returncode and "(fail)" in text and "error: expect" in text else "GREEN"
        shown[name] = next((line for line in text.splitlines() if line.startswith("(fail)")), "")[:150]
threads = [threading.Thread(target=work, args=(root,)) for root in sys.argv[1:]]
for t in threads: t.start()
for t in threads: t.join()
for fault in FAULTS: print(result[fault[0]], "", fault[0], "|", shown.get(fault[0], ""))
red = sum(r == "red" for r in result.values()); print(f"{red} of {len(FAULTS)} red"); sys.exit(red != len(FAULTS))
