import os,subprocess,sys,re
root=sys.argv[1]
C='packages/core/recipe-check.ts'; L='apps/engine/src/recipes.ts'; R='apps/engine/src/recipe.ts'; F='packages/format/directory.ts'; B='apps/engine/build.ts'; V='apps/engine/preview.ts'
TL='apps/engine/src/recipes.test.ts'; TR='apps/engine/src/recipe.test.ts'; TF='packages/format/directory.test.ts'; TB='apps/engine/build.test.ts'; TV='apps/engine/preview.test.ts'
faults=[
('start skips the compile step',C,'[...refusals, ...compileRefusals(recipe)]','refusals',TL),
('validate skips the compile step',R,'checked(directory, false, json, compileRefusals)','checked(directory, false, json)',TR),
('validate stops at the logo',R,'result.recipe === undefined ? [] : refusalsIn(result.recipe)','result.recipe === undefined || result.refusals.length > 0 ? [] : refusalsIn(result.recipe)',TR),
('a package of another system is taken',V,'if (target !== host) throw','if (target === undefined) throw',TV),
('the notice changes alone','apps/engine/src/preview.ts','This is a preview of OwnMCP with a built-in recipe.','This is an early OwnMCP with a built-in recipe.',TB),
('the marker changes alone',B,'"This is a preview of OwnMCP with a built-in recipe."','"This is an early OwnMCP with a built-in recipe."',TB),
('preview skips the check',V,'  await ran([process.execPath, engineEntry, "cli", "recipe", "validate", directory]);\n','',TV),
('contents skip the logo',F,'logo === undefined ? [] : checkLogo(logo)','logo === undefined ? [] : checkLogo(logo).slice(0, 0)',TL),
('contents lose the logo in a directory',F,'logo: Option.getOrUndefined(logo) })','logo: undefined })',TF),
('loader is silent about a refused recipe',L,'yield* Effect.logWarning(`A recipe is refused','yield* Effect.logDebug(`A recipe is refused',TL),
('a line break of a name reaches the log','apps/engine/src/terminal.ts','text.replace(/[\\p{Cc}\\p{Zl}\\p{Zp}]|\\p{Bidi_Control}/gu, written)','text.replace(steering, written)',TL),
('a long name fills the log','apps/engine/src/terminal.ts','line.length > length ?','line.length > 1e9 ?',TL),
('every refusal is in the log',L,'refusals.slice(0, refusalsNamed)','refusals.slice(0, 1e9)',TL),
('a refused recipe clears the earlier ones',L,'        const checked = checkRecipe(bytes);\n','        const checked = checkRecipe(bytes);\n        if (Result.isFailure(checked)) held.clear();\n',TL),
('the source of the engine is lost','apps/engine/src/engine.ts','options.recipes ?? noRecipes','noRecipes',TL),
('loader ends at a refused recipe',L,'if (Result.isFailure(checked)) yield*','if (Result.isFailure(checked)) break; else if (held.size < 0) yield*',TL),
('second recipe replaces the first',L,'else if (held.has(checked.success.document.id))','else if (held.size < 0)',TL),
('loader forgets the logo',L,'logo: new TextDecoder().decode(bytes.logo)','logo: ""',TL),
('build accepts the preview file',B,'.filter((file) => path.resolve(file) === previewEntry)','.filter((file) => path.resolve(file) === "")',TB),
('build accepts the words of the preview',B,'.includes(previewMarker) ?','.includes("no such words of a preview") ?',TB),
('preview keeps the build id of the machine',B,'hostBuild(id)','hostBuild()',TV),
]
faults=[fault for fault in faults if os.path.exists(f'{root}/{fault[1]}') and (fault[1]!=B or os.path.exists(f'{root}/{V}'))]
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
