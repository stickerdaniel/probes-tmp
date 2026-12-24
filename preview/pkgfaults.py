import sys
name=sys.argv[1]; V='apps/engine/preview.ts'; E='apps/engine/src/engine.ts'
faults={
'none':None,
'sums':(V,'listed.replace(before, after)','listed'),
'owner':(V,'"--root-owner-group", ',''),
'id':(V,'engine, buildIdIn(released))','engine)'),
'source':(E,'options.recipes ?? noRecipes','noRecipes'),
}
f=faults[name]
if f:
    s=open(f[0]).read(); assert s.count(f[1])==1; open(f[0],'w').write(s.replace(f[1],f[2]))
print('planted',name)
