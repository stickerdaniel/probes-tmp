sudo apt-get install -y -q --no-install-recommends xvfb openbox x11-utils xauth xdotool >/dev/null
bash .github/chrome-stable.sh
cat > "$RUNNER_TEMP/plants.py" <<"PROBE"
import signal,subprocess,sys,pathlib,re,os
signal.signal(signal.SIGTERM, lambda *_: sys.exit(1))
T=pathlib.Path(sys.argv[1]); C=sys.argv[2].split() if len(sys.argv)>2 else []
P='packages/browser/authoring/'
F={
 'the names above a text are left out':('snapshot.ts','text === said ? above : [...above, nodes.length - 1]','text === said ? above.slice(-1) : [nodes.length - 1]','nameFromAbove|labelInRow|frameInNamed'),
 'the check ends where the structure ends':('page.ts','const limits: WalkLimits = { elements: 200_000, characters: structureLimits.characters, read: 1_048_576 };','const limits: WalkLimits = structureLimits;','endOfMany'),
 'a text that the page draws elsewhere is not looked for':('page.ts','texts.length === 0 ? []','texts.length >= 0 ? []','columnsFar'),
 'a closed part of the page is laid out by the reading':('page.ts','asked.has(data) && !drawn.has(data) && isLaid(node)','data.trim() !== "" && isLaid(node)','closedDetails|skippedText'),
 'a shadow far from its text is not looked for':('areas.ts','near.has(node) || isDrawnElsewhere(node)','near.has(node)','farShadow|farReflection'),
 'a shadow of a first line far away is not looked for':('page.ts',' || isOutlined(node)','','farFirstLine'),
 'a shadow around a slot far away is not looked for':('page.ts','own.assignedSlot ?? own.parentElement','own.parentElement','farShadowOfSlot'),
 'the search ends after its first piece':('page.ts','isDone: open.length === 0','isDone: true','columnsFarOnLongPage'),
 'an object may have a filter':('areas.ts','"iframe", "object"]);\n\nconst holdsDocument = (drawn: Drawn, node: number) => frames.has(drawn.name(node)) || drawn.inner(node) !== undefined;','"iframe"]);\n\nconst holdsDocument = (drawn: Drawn, node: number) => frames.has(drawn.name(node));','filterAroundObject'),
 'a page that still shows what left it gets a picture':('snapshot.ts','let isChanging = isKept && (this.hasChanged || (document.visibilityState === "visible" && this.lastFrame !== document.timeline.currentTime))','let isChanging = false','page'),
 'a shadow tree that still shows what left it gets a picture':('snapshot.ts','isChanging ||= element.shadowRoot.querySelector(":active-view-transition") !== null','isChanging ||= false','still shows'),
 'nobody watches between two readings':('snapshot.ts','if (!this.hasChanged) requestAnimationFrame(look);','','elsewhere between'),
 'a page may stop the watch':('snapshot.ts',' || (document.visibilityState === "visible" && this.lastFrame !== document.timeline.currentTime)','','elsewhere between'),
 'the walk ends after its first piece':('snapshot.ts','isDone: open.length === 0','isDone: true','endOf'),
}
bad=0
def failing(k):
    o=subprocess.run([*C,'bun','test','--timeout','60000','./packages/browser/test/picture.ts','-t',f'(screen of 1|two readings) .*({k})'],cwd=T,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True).stdout
    ran=re.search(r'^ *(\d+) pass',o,re.M)
    return sorted(set(re.findall(r'^\(fail\) (.*?)(?: \[[\d.]+m?s\])?$',o,re.M))),int(ran[1]) if ran else 0
only=os.environ.get('ONLY','.')
before,rows=failing('|'.join(k for n,(f,a,b,k) in F.items() if re.search(only,n)))
print('BEFORE',rows,'rows green,',len(before),'red without a fault',before[:3],flush=True)
if before or not rows: sys.exit(2)
for n,(f,a,b,k) in F.items():
    if not re.search(only,n): continue
    p=T/P/f; s=p.read_text(encoding='utf8'); assert s.count(a)==1,(n,s.count(a))
    try:
        p.write_text(s.replace(a,b).replace(' || texts.length === 0','') if 'closed part' in n else s.replace(a,b),encoding='utf8')
        x,_=failing(k)
    finally: p.write_text(s,encoding='utf8')
    bad+=not x
    print('RED  ' if x else 'GREEN',n,'|',len(x),'|',', '.join(y[-50:] for y in x),flush=True)
sys.exit(bad>0)
PROBE
python3 -I "$RUNNER_TEMP/plants.py" "$PWD" "xvfb-run -a"
