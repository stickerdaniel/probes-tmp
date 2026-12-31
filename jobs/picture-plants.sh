sudo apt-get install -y -q --no-install-recommends xvfb openbox x11-utils xauth xdotool >/dev/null
bash .github/chrome-stable.sh
cat > "$RUNNER_TEMP/plants.py" <<"PROBE"
import subprocess,sys,pathlib,re,os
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
}
bad=0
for n,(f,a,b,k) in F.items():
    p=T/P/f; s=p.read_text(encoding='utf8'); assert s.count(a)==1,(n,s.count(a))
    try:
        p.write_text(s.replace(a,b).replace(' || texts.length === 0','') if 'closed part' in n else s.replace(a,b),encoding='utf8')
        o=subprocess.run([*C,'bun','test','--timeout','60000','./packages/browser/test/picture.ts','-t',f'(screen of 1|two readings) .*({k})'],cwd=T,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True).stdout
    finally: p.write_text(s,encoding='utf8')
    x=sorted(set(re.findall(r'^\(fail\) (.*?) \[',o,re.M))); bad+=not x
    print('RED  ' if x else 'GREEN',n,'|',len(x),'|',', '.join(y[-50:] for y in x),flush=True)
sys.exit(bad>0)
PROBE
python3 -I "$RUNNER_TEMP/plants.py" "$PWD" "xvfb-run -a"
