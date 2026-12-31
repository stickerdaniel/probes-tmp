cat > "$RUNNER_TEMP/faults.py" <<"PROBE"
import subprocess, pathlib, re, shutil, sys, os
from concurrent.futures import ThreadPoolExecutor
T=os.getcwd()
B='packages/browser/authoring/'
F={
 'a click that leaves the page keeps its bodies':('scope.ts','    if (!successor) return close();\n','    if (!successor) return undefined;\n'),
 'a closed tab is not counted':('scope.ts','(isClosed ? [session] : [])','[]'),
 'a frame that leaves is not counted':('scope.ts','other.hasLeft ||= !other.isEmpty;',''),
 'a new frame counts as leaving when it loads':('scope.ts','isEmpty: waitingForDebugger','isEmpty: false'),
 'a frame that is removed is not counted':('scope.ts','    if (other !== undefined) other.hasLeft = true;\n',''),
 'a frame of the page before counts':('scope.ts','    for (const [id, { isTab }] of elsewhere) if (!isTab) elsewhere.delete(id);\n',''),
 'a worker of the page before is held':('scope.ts','    workers.clear();\n',''),
 'the page before a navigation keeps its bodies':('recorder.ts','observe === undefined || isBefore(hop)','observe === undefined'),
 'a tab that the page opens is not counted':('tabs.ts','if (hasBegun && isOpened(info.targetId)) created += 1;',''),
 'a tab that the page asks for is not counted':('tabs.ts','asked += 1;','asked += 0;'),
 'a tab without an opener is not counted':('tabs.ts',' || (event.method === "Page.frameRequestedNavigation" && Option.isSome(Requested(event.params)))',''),
 'a tab of another page counts':('tabs.ts','opener !== undefined && (opener === page || isOpened(opener))','opener !== undefined'),
 'a new shared worker is not counted':('tabs.ts','if (hasBegun) started += 1;',''),
 'a running shared worker is not heard':('tabs.ts','...[...shared].map((targetId) => ({ targetId, isTab: false }))',''),
 'a tab from before that refuses is not counted':('recorder.ts','      unheard.add(before.targetId);\n',''),
 'a tab from before whose pages are unknown counts as heard':('recorder.ts','(isOpen || !scope.leaves(of))','true'),
 'a silent session is waited for twice':('recorder.ts','silent.has(of) ? Duration.zero : lastAnswer','lastAnswer'),
 'a closed recording that keeps its content':('recorder.ts','missed > 0 ? undefined : yield* established','yield* established'),
}
def main():
    bad=0
    for n,(f,a,b) in F.items():
        p=pathlib.Path(T,B,f); s=p.read_text()
        if s.count(a)!=1: print('ODD',n,s.count(a),flush=True); bad+=1; continue
        try:
            p.write_text(s.replace(a,b))
            o=subprocess.run(['bun','test','--timeout','4000','packages/browser/authoring/recorder.test.ts','-t','recording|credential|scope'],cwd=T,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True,stdin=subprocess.DEVNULL).stdout
        finally: p.write_text(s)
        x=re.findall(r'^\(fail\) (.*?) \[',o,re.M)
        bad+=not x
        print('RED  ' if x else 'GREEN',n,'|',len(x),'|',(x or [''])[0][-120:],flush=True)
    sys.exit(bad>0)
main()
PROBE
python3 -I "$RUNNER_TEMP/faults.py"
