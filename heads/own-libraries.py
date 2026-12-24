import glob,hashlib,sys
f='packages/mirror/selection.ts'; s=open(f,encoding='utf-8',newline='').read()
def sha(p): return hashlib.sha256(open(glob.glob(p)[0],'rb').read()).hexdigest()
pairs=((("dc24a072bd1bb6f6c6f463479bf646e4b9d14986f062e5e10cd381f066b4a9da",'packages/sqlcipher/build/*/sqlcipher.node'),("197412a77e3679d27fd3b53e13d0e72f8919bb8c4effc280da395aca3d5c0288",'packages/icu/build/*/ownmcp-icu.dll')) if sys.platform=='win32' else (("636cd2b50b2ff5cea472c46550211120c5ae54f466b021c71eb9ad6c6cfcc2e5",'packages/sqlcipher/build/*/sqlcipher.node'),("b6163b188bc1edef1c63bbb455d48690e97934f9c45e1fcce808b4aa30ace3a8",'packages/icu/build/*/libownmcp-icu.so')))
for old,p in pairs:
    assert s.count(old)==1,(old,s.count(old)); s=s.replace(old,sha(p))
open(f,'w',encoding='utf-8',newline='').write(s)
