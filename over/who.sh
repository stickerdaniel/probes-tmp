sed -i.bak 's/keepalive: false, //' apps/engine/test/bridge/harness.ts
count() { netstat -an -p tcp 2>/dev/null | grep TIME_WAIT > now.txt; echo "$1: $(wc -l < now.txt | tr -d ' ') waiting"; }
count "before the tests"
for file in scripts/bridge-conformance-control.test.ts scripts/bridge-conformance-files.test.ts scripts/bridge-conformance-session.test.ts scripts/bridge-conformance-end.test.ts apps/engine/test/bridge packages/bridge-sdk; do
  bun test --timeout 60000 $file > one.txt 2>&1
  count "after $file ($(grep -cE '^\(pass\)' one.txt) pass)"
done
echo "remote ports with the most:"; awk '{print $3}' now.txt | sort | uniq -c | sort -rn | head -5
echo "local ports with the most:"; awk '{print $2}' now.txt | sort | uniq -c | sort -rn | head -5
netsh int ipv4 show dynamicport tcp 2>/dev/null || sysctl net.inet.ip.portrange.first net.inet.ip.portrange.last net.inet.tcp.msl
