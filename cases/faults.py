import subprocess,sys,re
root=sys.argv[1]
T='apps/engine/test/recipe-cases.test.ts'
faults=[
('the engine names a signed-out read otherwise','packages/core/recipe.ts','new Rejected({ operation: operation.id, error: "SignedOut" })','new Rejected({ operation: operation.id, error: "UpstreamChanged" })',T),
('the assistant gets another error class','packages/front/server.ts','const { content, _meta, ...result } = toToolResult(error);','const { content, _meta, ...result } = toToolResult({ _tag: "UpstreamChanged" });',T),
('the command line prints another error','packages/actions/cli.ts','{ ...encodeError(failure.error), code:','{ ...encodeError({ _tag: "OutcomeUnknown" }), code:',T),
('a tool loses its view','apps/engine/src/views.ts','return view === undefined || !isRead(definition) ? definition : { ...definition, view };','return definition;',T),
('a page is issued for another device','apps/engine/src/dispatch.ts','compileRecipe(recipe, { account, device, generation: 0, subject })','compileRecipe(recipe, { account, device: "", generation: 0, subject })',T),
('the subject of an account is lost','apps/engine/src/dispatch.ts','enrolled.bindings.find((binding) => binding.origin === origin)?.subject','undefined',T),
('a tool is missing in the catalog','apps/engine/src/dispatch.ts','definitionsIn([offer]).map(','definitionsIn([offer]).slice(1).map(',T),
]
part,parts=map(int,sys.argv[2].split('/')); missed=0
for name,file,old,new,test in faults[part::parts]:
    p=f'{root}/{file}'; s=open(p).read(); n=s.count(old)
    if n!=1: print(f'BROKEN {name}: {n} places'); missed+=1; continue
    open(p,'w').write(s.replace(old,new))
    try:
        r=subprocess.run(['bun','test','--timeout','60000',test],cwd=root,capture_output=True,text=True,errors='replace'); out=r.stdout+r.stderr
        failed=sorted(set(x.split(' [')[0] for x in re.findall(r'^\(fail\) (.*)$',out,re.M)))
        print(('CAUGHT ' if r.returncode else 'MISSED ')+name+' | '+(' ; '.join(f[:120] for f in failed) or out[-300:].replace('\n',' ')),flush=True); missed+=r.returncode==0
    finally: open(p,'w').write(s)
print('missed',missed)
