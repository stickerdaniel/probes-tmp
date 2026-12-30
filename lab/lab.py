import collections, hashlib, json, os, re, shutil, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
part, label = sys.argv[1:3]
F='crates/supervisor/src/engine_supervisor.rs'
N='engine_supervisor::tests::lines_of_an_earlier_generation_neither_publish_an_endpoint_nor_answer_the_heartbeat'
os.chdir('source/apps/desktop')
B=os.path.abspath('../../../bin')
os.makedirs(B)
old=open(F).read()
subprocess.run(['git','apply','../lab/test.patch'],cwd='../..',check=True)
new=open(F).read()
assert old!=new
def sub(s,a,b):
    assert s.count(a)==1,(s.count(a),a)
    return s.replace(a,b)
def probe(s):
    s=sub(s,'''        let mut heartbeat = Heartbeat::new(self.timing.ping_every, self.timing.hang_after);
        loop {
''','''        let mut heartbeat = Heartbeat::new(self.timing.ping_every, self.timing.hang_after);
        let mut probe = Probe::new();
        loop {
            probe.turn(ready);
''')
    s=sub(s,'#[cfg(test)]\nmod tests {','''struct Probe { last: Instant, widest: Duration, turns: u32, ready: bool }
impl Probe {
    fn new() -> Probe { Probe { last: Instant::now(), widest: Duration::ZERO, turns: 0, ready: false } }
    fn turn(&mut self, ready: bool) {
        let stall = std::env::var("STALL").unwrap_or_default();
        let (kind, millis) = stall.split_once(':').unwrap_or(("", "0"));
        let millis = Duration::from_millis(millis.parse().unwrap_or(0));
        if (kind == "start" && self.turns == 0) || (kind == "once" && ready && !self.ready) || (kind == "each" && ready) {
            thread::sleep(millis);
        }
        self.ready = ready;
        self.turns += 1;
        self.widest = self.widest.max(self.last.elapsed());
        self.last = Instant::now();
    }
}
impl Drop for Probe {
    fn drop(&mut self) { eprintln!("PROBE turns {} widest turn {:?}", self.turns, self.widest.max(self.last.elapsed())); }
}

#[cfg(test)]
mod tests {''')
    a='                std::thread::sleep(Duration::from_millis(20));\n            }\n        });'
    if a in s:
        s=sub(s,a,'''                std::thread::sleep(Duration::from_millis(20));
                if std::env::var("STALL").as_deref() == Ok("feeder:600") { std::thread::sleep(Duration::from_millis(600)); }
            }
        });''')
    return s
G='if generation == running.generation =>'
plants={'plain':lambda s:s,'probe':probe,
 'endpoint':lambda s:sub(s,G,'if generation == running.generation || line.starts_with("ready ") =>'),
 'pong':lambda s:sub(s,G,'if generation == running.generation || line == "pong" =>')}

def build(v,p):
    open(F,'w').write(plants[p]({'old':old,'new':new}[v]))
    r=subprocess.run(['cargo','test','--locked','-p','ownmcp-supervisor','--lib','--no-run','--message-format=json'],stdout=subprocess.PIPE,text=True)
    assert r.returncode==0,(v,p)
    exe=[m['executable'] for m in map(json.loads,filter(lambda l:l.startswith('{'),r.stdout.splitlines())) if m.get('reason')=='compiler-artifact' and m.get('executable') and m['target']['name']=='ownmcp_supervisor']
    assert len(exe)==1,exe
    shutil.copy(exe[0],f'{B}/{v}-{p}')
def run(b,stall):
    r=subprocess.run([f'{B}/{b}',N,'--exact','--nocapture'],env=dict(os.environ,STALL=stall),capture_output=True,text=True,timeout=240)
    t=r.stdout+r.stderr
    assert 'running 1 test' in t,t
    m=re.search(r"panicked at [^\n]*\n([^\n]*(?:\n +(?:left|right)[^\n]*)*)",t)
    p=re.search('PROBE.*',t)
    return ('green' if r.returncode==0 else 'red'),((m.group(1) if m else '')+' | '+(p.group(0) if p else '')).replace('\n',' ')
missed=[]
def report(b,s,res,want):
    n=collections.Counter(k for k,_ in res)
    ok=want is None or n[want]==len(res)
    if not ok: missed.append((b,s))
    print('RESULT',label,b,s or '-','runs',len(res),'green',n['green'],'red',n['red'],'' if ok else 'UNEXPECTED',flush=True)
    seen=sorted(res,key=lambda r:r[0]!='red')
    for k,text in seen[:4]: print('   ',k,text,flush=True)
subprocess.run(['nproc'])
kinds=('probe','endpoint','pong') if part=='stalls' else ('probe',)
for v in ('old','new'):
    for p in kinds: build(v,p)
sums={n:hashlib.sha256(open(f'{B}/{n}','rb').read()).hexdigest() for n in os.listdir(B)}
assert len(sums)==2*len(kinds)==len(set(sums.values())),sums
print(len(sums),'distinct binaries',flush=True)
began=time.monotonic()
if part=='stalls':
    cases=[('old-pong','',4,'red'),('old-endpoint','',8,'red'),('new-pong','',8,'red'),('new-endpoint','',8,'red')]
    for v,want in (('old','red'),('new','green')):
        cases+=[(v+'-probe',s,8,want) for s in ('start:2400','once:2400')]
        cases+=[(v+'-probe',s,8,None if v=='old' else 'green') for s in ('each:300','each:450','')]
    cases.append(('old-probe','feeder:600',8,'red'))
    with ThreadPoolExecutor(4) as e:
        for b,s,futures,want in [(b,s,[e.submit(run,b,s) for _ in range(n)],w) for b,s,n,w in cases]:
            report(b,s,[f.result() for f in futures],want)
else:
    burners=[subprocess.Popen(['timeout','600','yes'],stdout=subprocess.DEVNULL) for _ in range(24)]
    try:
        with ThreadPoolExecutor(4) as e:
            started=[(v,e.submit(run,v+'-probe','')) for _ in range(200) for v in ('old','new')]
            res=[(v,f.result()) for v,f in started]
        print('burners alive at the end',sum(b.poll() is None for b in burners),flush=True)
    finally:
        for b in burners: b.terminate()
        for b in burners: b.wait()
    for v,want in (('old',None),('new','green')): report(v+'-probe','load',[r for k,r in res if k==v],want)
print('seconds',round(time.monotonic()-began),flush=True)
sys.exit(bool(missed))
