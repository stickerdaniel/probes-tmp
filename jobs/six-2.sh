sudo apt-get install -y -q --no-install-recommends xvfb openbox x11-utils xauth xdotool >/dev/null
bash .github/chrome-stable.sh
cat > "$RUNNER_TEMP/six.py" <<"PROBE"
p='packages/browser/authoring/posted.ts'; s=open(p,encoding='utf8',newline='').read()
a='return ask(sent.requestId, event.sessionId).pipe('; assert s.count(a)==1
s=s.replace(a,'const asked = performance.now(); console.log("SIX sent", isDocument, sent.requestId, sent.loaderId, sent.request.url.slice(-30));\n'+a+'Effect.tapError((why) => Effect.sync(() => console.log("SIX refused", Math.round(performance.now() - asked), isDocument, sent.requestId, JSON.stringify(why)))), Effect.tap(() => Effect.sync(() => console.log("SIX answered", Math.round(performance.now() - asked), isDocument, sent.requestId))),')
open(p,'w',encoding='utf8',newline='').write(s)
p='packages/browser/authoring/recorder.ts'; s=open(p,encoding='utf8',newline='').read()
a='return missing + posted.missing() + tabs.unheard()'; assert s.count(a)==1
s=s.replace(a,'console.log("SIX parts", JSON.stringify({ missing, proofs: proofs.missing(), posted: posted.missing(), tabs: tabs.unheard(), skipped, isCaughtUp }));\n'+a)
a='const seen = (event: Event) =>\n      Effect.gen(function* () {\n'; assert s.count(a)==1
s=s.replace(a,a+'        if (/^(Page.frame(Navigated|RequestedNavigation|StartedNavigating|StoppedLoading|Detached)|Network.loadingFailed|Target.)/u.test(event.method)) console.log("SIX event", Math.round(performance.now()), event.method, JSON.stringify(event.params).slice(0, 260));\n')
open(p,'w',encoding='utf8',newline='').write(s)
PROBE
python3 -I "$RUNNER_TEMP/six.py" || exit 1
e=0
xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bun test --timeout 120000 ./packages/browser/test/recorder.ts -t "masks what an answer issues when Chrome shows" --rerun-each 150 || e=1
exit $e
