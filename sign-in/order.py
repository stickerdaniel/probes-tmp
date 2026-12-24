import sys
def sub(p,*pairs):
    s=open(p).read()
    for a,b in pairs:
        assert s.count(a)==1,(p,a,s.count(a)); s=s.replace(a,b)
    open(p,'w').write(s)
what=sys.argv[1]
probe='apps/desktop/src-tauri/src/probe.js'
if what=='log':
    sub(probe,
    ('    await invoke("links", { listener: `__CHANNEL__:${listener}` });\n    await report("listening");','    mine = true;\n    const own = invoke("links", { listener: `__CHANNEL__:${listener}` });\n    mine = false;\n    await own;\n    await report(`order, loaded at ${loaded}, ${asks.join(", ")}`);\n    await report("listening");\n    await report(`order later, ${asks.join(", ")}`);'),
    ('  let drags = 0;\n','  let drags = 0;\n  let mine = false;\n  let loaded = 0;\n  const asks = [];\n  window.addEventListener("load", () => (loaded = Math.round(performance.now())));\n'),
    ('    const answer = fetched(resource, options);\n','    if (resource === internals()?.convertFileSrc("links", "ipc")) asks.push(`${mine ? "script" : "app"} asks at ${Math.round(performance.now())}`);\n    const answer = fetched(resource, options);\n'),
    )
    sub('apps/desktop/src-tauri/tests/grants.rs',
    ('    assert!(forwarded.success(), "the second shell ended with {forwarded}");\n','    assert!(forwarded.success(), "the second shell ended with {forwarded}");\n    for line in lines.lock().unwrap().iter().filter(|line| line.contains("probe order")) {\n        eprintln!("SEEN {line}");\n    }\n'))
if what=='late':
    sub('apps/desktop/src/effect/App.ts',('followLinks((deliver: (delivery: Delivery) => void) => listenForLinks(checked(deliver)), {','followLinks((deliver: (delivery: Delivery) => void) => new Promise((wait) => setTimeout(wait, 2_000)).then(() => listenForLinks(checked(deliver))), {'))
