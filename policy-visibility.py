import collections,datetime as dt,json,re,subprocess as sp,sys,tempfile,time
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from policy import main as trials
from bench import bins,out,record
predicate='process == "syspolicyd" OR process BEGINSWITH "XProtect" OR eventMessage CONTAINS "ownmcp-policy-"'
def parse(text):
 seen=[]
 for line in text.splitlines():
  try:e=json.loads(line)
  except ValueError:continue
  if isinstance(e,dict) and 'eventMessage' in e and 'timestamp' in e:seen.append(e)
 return seen

def main():
 tm=time.time();counts={};events={};stamp=dt.datetime.fromtimestamp(tm-1).strftime('%Y-%m-%d %H:%M:%S')
 with tempfile.TemporaryDirectory() as temp:
  path=Path(temp)/'live';err=Path(temp)/'diag'
  with path.open('wb') as f,err.open('wb') as g:
   live=sp.Popen(['/usr/bin/log','stream','--level','debug','--style','ndjson','--predicate',predicate],stdout=f,stderr=g)
   try:
    time.sleep(.5);sp.run(['/usr/bin/logger','ownmcp-policy-reader-control']);trials();a=time.time();check=sp.run(['/usr/sbin/spctl','--assess','--type','execute','-vv',bins/'bytecode/ownmcp-engine'],capture_output=True,text=True,timeout=60);b=time.time();time.sleep(.5)
   finally:
    live.terminate();live.wait(8)
  hist=sp.run(['sudo','-n','/usr/bin/log','show','--start',stamp,'--style','ndjson','--debug','--info','--predicate',predicate],capture_output=True,text=True,timeout=120)
  for source,raw in [('live',path.read_text(errors='replace')),('history',hist.stdout)]:
   values=parse(raw);counts[source]=dict(bytes=len(raw),records=len(values),marker=sum('ownmcp-policy-reader-control' in e['eventMessage'] for e in values))
   for e in values:
    t=e['timestamp'];proc=Path(e.get('processImagePath','unknown')).name;msg=e['eventMessage'];events[t,proc,msg]=e
  rows=list(map(json.loads,(out/'policy.jsonl').read_text().splitlines()));inodes={r['path'] for r in rows};keys={};records=[];fmts=collections.Counter();procs=collections.Counter()
  for (ts,p,m),e in events.items():
   try:t=dt.datetime.fromisoformat(ts).timestamp()
   except ValueError:continue
   procs[p]+=1;fmt=e.get('formatString','')
   if p=='syspolicyd' and fmt and not any(x in fmt for x in ['file://','/Users/','/private/']):fmts[fmt[:220]]+=1
   token=re.search(r'\(path: ([0-9a-f]+)\)',m);token=token[1] if token else None;match=next((x for x in inodes if x in m),None)
   if token and match:keys[token]=match
   if match or p=='syspolicyd' or p.startswith('XProtect'):records.append((t,p,token,match,[word for word in ['gk performscan','gk scan complete','gk xprotect results','gatekeeper','assessment','scan','cache','allow','deny','evaluate'] if word in m.lower()]))
  for row in rows:
   window=[r for r in records if row['epoch']-.002<=r[0]<=row['end_epoch']+.002];specific=[r for r in window if (r[3] or keys.get(r[2]))==row['path']];record('visibility.jsonl',block=row['block'],action=row['action'],state=row['state'],attributed=[dict(process=p,classes=words,t=t) for t,p,k,m,words in specific],concurrent_syspolicyd=sum(p=='syspolicyd' for t,p,k,m,words in window),concurrent_syspolicyd_scan=sum(p=='syspolicyd' and 'scan' in words for t,p,k,m,words in window))
  record('visibility-context.jsonl',sources=counts,process_counts=procs,formats=fmts.most_common(75),live_rc=live.returncode,live_diag=err.read_text(errors='replace')[:500],history_rc=hist.returncode,history_diag=hist.stderr[:500],control_rc=check.returncode,control_reply=(check.stderr+check.stdout)[:300],control_events=sum(p=='syspolicyd' for t,p,k,m,words in records if a<=t<=b),paths_matched=len({r[3] for r in records if r[3]}))
if __name__=='__main__':main()
