import subprocess,sys,re
root=sys.argv[1]
C='packages/core/recipe-check.ts'; L='apps/engine/src/recipes.ts'; R='apps/engine/src/recipe.ts'; F='packages/format/directory.ts'; B='apps/engine/build.ts'; V='apps/engine/preview.ts'
TL='apps/engine/src/recipes.test.ts'; TR='apps/engine/src/recipe.test.ts'; TF='packages/format/directory.test.ts'; TB='apps/engine/build.test.ts'; TV='apps/engine/preview.test.ts'
faults=[
('start skips the compile step',C,'[...refusals, ...compileRefusals(recipe)]','refusals',TL),
('validate skips the compile step',R,'const refusals = compileRefusals(recipe);','const refusals = compileRefusals(recipe).slice(1);',TR),
('preview skips the compile step',V,'...(recipe === undefined ? [] : compileRefusals(recipe))','...(recipe === undefined ? [] : [])',TV),
('preview names another reason',V,'refusals.map(refusalLine)','refusals.map(({ reason }) => reason)',TV),
('contents skip the logo',F,'logo === undefined ? [] : checkLogo(logo)','logo === undefined ? [] : checkLogo(logo).slice(0, 0)',TL),
('contents lose the logo in a directory',F,'logo: Option.getOrUndefined(logo) })','logo: undefined })',TF),
('loader is silent about a refused recipe',L,'yield* Effect.logWarning(`A recipe is refused','yield* Effect.logDebug(`A recipe is refused',TL),
('loader ends at a refused recipe',L,'if (Result.isFailure(checked)) yield*','if (Result.isFailure(checked)) break; else if (held.size < 0) yield*',TL),
('second recipe replaces the first',L,'else if (held.has(checked.success.document.id))','else if (held.size < 0)',TL),
('loader forgets the logo',L,'logo: new TextDecoder().decode(bytes.logo)','logo: ""',TL),
('build accepts the preview file',B,'.filter((file) => path.resolve(file) === previewEntry)','.filter((file) => path.resolve(file) === "")',TB),
('build accepts the words of the preview',B,'.includes(previewMarker) ?','.includes("no such words of a preview") ?',TB),
('preview keeps the build id of the machine',B,'hostBuild(id)','hostBuild()',TV),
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
