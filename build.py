import base64, hashlib, json, os, platform, shutil, subprocess as sp, sys, tarfile
from pathlib import Path
root=Path(__file__).resolve().parent
work=Path(os.environ['RUNNER_TEMP'])/'build-lab'; work.mkdir()
output=root/'out'; output.mkdir(exist_ok=True)
bins=root/'bins'; bins.mkdir()
win=sys.platform=='win32'; mac=sys.platform=='darwin'; ext='.exe' if win else ''
arch={'ARM64':'aarch64','arm64':'aarch64','AMD64':'x64','x86_64':'x64'}.get(platform.machine(),platform.machine()); target=('windows' if win else sys.platform)+'-'+arch
pin='f7c247c217cb58963348cf43c2f0f6667ab7b391'
lock=json.loads((root/'bun-lock.json').read_text())[target]
def sha(p,alg='sha256'):
 with p.open('rb') as f:return hashlib.file_digest(f,alg).digest()
def info(p):return dict(sha256=sha(p).hex(),bytes=p.stat().st_size)
def run(*cmd, cwd=None, capture=False):
 print('>',*(str(x) for x in cmd),flush=True);p=sp.run(cmd,check=True,cwd=cwd,stdout=sp.PIPE if capture else None);return p.stdout.decode().strip() if capture else None
def fetch(url,p):
 run('curl','--retry','3','--fail','--silent','--show-error','--location',url,'--output',p)
def signed(p):
 if mac:
  run('codesign','-f','-s','-','--options','runtime','--timestamp=none','--entitlements',root/'entitlements.plist',p);run('codesign','--verify','--strict',p)
source=work/'source.tar.gz';fetch('https://codeload.github.com/ownmcp/ownmcp/tar.gz/'+pin,source)
with tarfile.open(source) as tf:tf.extractall(work/'source',filter='data')
src=work/'source'/('ownmcp-'+pin)
manifest=dict(source=dict(commit=pin,**info(source)),target=target,image=os.getenv('ImageVersion'),platform=platform.platform(),compilers={},binaries={},build_commands={})
def save(): (output/'build.json').write_text(json.dumps(manifest,indent=2))
save()
compilers=[]
for key,revision in [('1.4.5','1.4.5+a7733435c'),('1.4.5-canary.20261211.1','1.5.0-canary.1+11f320e47')]:
 entry=lock[key]; archive=work/(key+'.tgz');fetch(entry['url'],archive);assert 'sha512-'+base64.b64encode(sha(archive,'sha512')).decode()==entry['integrity'];bun=work/key/('bun'+ext);bun.parent.mkdir()
 with tarfile.open(archive) as tf:
  member=[x for x in tf.getmembers() if x.name.rsplit('/',1)[-1]=='bun'+ext and x.isfile()];assert len(member)==1,[x.name for x in tf.getmembers()];
  with bun.open('wb') as f:shutil.copyfileobj(tf.extractfile(member[0]),f)
 bun.chmod(0o755);actual=run(bun,'--revision',capture=True);assert actual==revision,(actual,revision);manifest['compilers'][key]=dict(**entry,archive=info(archive),executable=info(bun),revision=actual);save();compilers.append(bun)
run(compilers[0],'install','--frozen-lockfile','--ignore-scripts',cwd=src)
run('rustup','toolchain','install','1.100.1','--profile','minimal');os.environ['RUSTUP_TOOLCHAIN']='1.100.1';manifest['rustc']=run('rustc','-Vv',capture=True)
for name,loc in [('product',src/'apps/engine/launcher'),('thin',root/'thin')]:
 os.environ['CARGO_TARGET_DIR']=str(work/name);run('cargo','build','--release','--locked','--manifest-path',loc/'Cargo.toml',cwd=loc)
variants=[('bytecode',['--bytecode','--format=esm'],compilers[0])]
for name,flags in [('plain',[]),('bc',['--bytecode','--format=esm']),('aot',['--format=esm','--aot'])]:
 for trim in (False,True):variants.append((name+('-trim' if trim else ''),flags+(['--trim'] if trim else []),compilers[1]))
for variant,flags,compiler in variants:
 if variant not in os.getenv("BUILD_VARIANTS",",".join(v[0] for v in variants)).split(","):continue
 d=bins/variant;d.mkdir();mirror=src/'packages/mirror'; marker={'linux-x64':'linux-x86_64','darwin-aarch64':'darwin-aarch64','windows-x64':'windows-x86_64'}.get(target,'development');exe=d/('ownmcp-engine'+ext)
 cmd=[str(compiler),'build','--compile','--compile-autoload-package-json','--no-compile-autoload-dotenv','--no-compile-autoload-bunfig','--compile-exec-argv=--no-install',*flags,'--define',f'OWNMCP_BUILD="ownmcp-build:{marker}:probe"','--metafile='+str(work/(variant+'.json')),'--root',str(mirror),str(src/'apps/engine/src/main.ts'),str(mirror/'credential-linux-worker.ts'),'--outfile',str(exe)]
 manifest['build_commands'][variant]=cmd;save()
 try:run(*cmd,cwd=src)
 except sp.CalledProcessError as err:
  raise
  manifest['aot_compile_error']=err.returncode;save();shutil.rmtree(d);continue
 for source_dir,name,dest in [('product','ownmcp','ownmcp'),('product','ownmcp-stdio','ownmcp-stdio'),('thin','ownmcp-stdio','thin-stdio')]:shutil.copy2(work/source_dir/'release'/(name+ext),d/(dest+ext))
 for p in sorted(d.iterdir()):signed(p); manifest['binaries'][p.relative_to(bins).as_posix()]=info(p)
 if mac and variant=='bytecode':
  helper=bins/'usage';run('cc','-O2',root/'darwin-usage.c','-o',helper);signed(helper);manifest['binaries']['usage']=info(helper)
 save()
