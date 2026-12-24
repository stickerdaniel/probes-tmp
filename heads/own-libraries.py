import glob,hashlib
f='packages/mirror/selection.ts'; s=open(f).read()
def sha(p): return hashlib.sha256(open(glob.glob(p)[0],'rb').read()).hexdigest()
for old,p in (("636cd2b50b2ff5cea472c46550211120c5ae54f466b021c71eb9ad6c6cfcc2e5",'packages/sqlcipher/build/*/sqlcipher.node'),("b6163b188bc1edef1c63bbb455d48690e97934f9c45e1fcce808b4aa30ace3a8",'packages/icu/build/*/libownmcp-icu.so')):
    assert s.count(old)==1; s=s.replace(old,sha(p))
open(f,'w').write(s)
