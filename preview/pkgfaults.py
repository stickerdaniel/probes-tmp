import sys
name=sys.argv[1]; V='apps/engine/preview.ts'; E='apps/engine/src/engine.ts'
found='recipes: RecipeSource = Effect.sync(() => { const { existsSync, readFileSync } = require("node:fs"); const at = %s; return existsSync(path.join(at, "recipe.json")) ? [{ recipe: new Uint8Array(readFileSync(path.join(at, "recipe.json"))), logo: new Uint8Array(readFileSync(path.join(at, "icon.svg"))) }] : []; })'
faults={
'none':None,
'sums':(V,'listed.replace(before, after)','listed'),
'owner':(V,'"--root-owner-group", ',''),
'id':(V,'engine, buildIdIn(released))','engine)'),
'version':(V,'"$&~preview"','"$&"'),
'depends':(V,'.replace(/^Version: .*$/mu, "$&~preview")','.replace(/^Version: .*$/mu, "$&~preview").replace(/^Depends: .*\\n/mu, "")'),
'lines':(V,'await writeFile(sums, listed.replace(before, after));','await writeFile(sums, `${after}\\n`);'),
'source':(E,'options.recipes ?? noRecipes','noRecipes'),
'beside':(E,'recipes: RecipeSource = noRecipes',found%'path.dirname(process.execPath)'),
'data':(E,'recipes: RecipeSource = noRecipes',found%'path.join(process.env["HOME"] ?? "", ".local", "share", "dev.ownmcp.desktop")'),
}
f=faults[name]
if f:
    s=open(f[0]).read(); assert s.count(f[1])==1,(name,s.count(f[1])); open(f[0],'w').write(s.replace(f[1],f[2]))
print('planted',name)
