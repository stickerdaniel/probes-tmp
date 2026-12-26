import json, os, sys, time
log = open(os.environ.get("PROBE_LOG") or sys.argv[1], "a", buffering=1)
log.write(f"START {time.strftime('%X')} args={sys.argv[2:]}\n")
for line in sys.stdin:
    log.write("IN " + line.strip()[:1500] + "\n")
    try: m = json.loads(line)
    except ValueError: continue
    if "id" not in m or "method" not in m: continue
    if m["method"] == "initialize":
        r = {"result": {"protocolVersion": m["params"]["protocolVersion"], "capabilities": {"tools": {}}, "serverInfo": {"name": "probe", "version": "1"}}}
    elif m["method"] == "tools/list":
        r = {"result": {"tools": []}}
    else:
        r = {"error": {"code": -32601, "message": "Method not found"}}
    print(json.dumps({"jsonrpc": "2.0", "id": m["id"], **r}), flush=True)
log.write("END\n")
