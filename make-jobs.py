import json
import sys

head, merge, runs = sys.argv[1], sys.argv[2], int(sys.argv[3])
modes = ["serial", "parallel"] if runs == 1 else ["parallel"]
print(json.dumps([{"variant": "baseline", "label": f"{mode}-{run}", "os": f"{system}-latest", "head": head, "merge": merge, "mode": mode} for system in ("ubuntu", "windows", "macos") for mode in modes for run in range(1, runs + 1)]))
