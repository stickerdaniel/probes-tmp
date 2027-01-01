import re, json, pathlib, subprocess, yaml
O = "/home/t3/Code/ownmcp"; BASE = "46145672c54316cd4045b73d0c0b8f44753ca575"; HOME = "D:/a/ownmcp/ownmcp"
def git(*w): return subprocess.run(["git", "-C", O, *w], capture_output=True, text=True, check=True).stdout
flow = yaml.safe_load(git("show", BASE + ":.github/workflows/release.yml"))
setup = "fix/flush-setup-texts"
pathlib.Path("setup.patch").write_text(git("diff", git("merge-base", BASE, setup).strip(), setup))
CHECKOUT = "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1"
steps = [{"run": "git config --global core.autocrlf false"}, {"uses": CHECKOUT, "with": {"persist-credentials": False}},
  {"run": 'cp setup.patch plant.sh removal-rounds.ts "$RUNNER_TEMP/"'},
  {"working-directory": "D:/a", "run": f"mkdir -p {HOME} && cd {HOME} && git init -q && git fetch -q --depth 1 https://github.com/ownmcp/ownmcp.git {BASE} && git checkout -q FETCH_HEAD && git apply \"$RUNNER_TEMP/setup.patch\" && bash \"$RUNNER_TEMP/plant.sh\" '${{{{ matrix.list }}}}' && cp \"$RUNNER_TEMP/removal-rounds.ts\" apps/engine/test/"}]
job = flow["jobs"]["package_windows"]
skip = ("Run the installed store", "Run the mirror", "Check the installed ICU", "Build stored search", "Check mirror handle", "Sign an assistant")
for step in job["steps"][1:]:
    title = step.get("name", "")
    if title.startswith(("Verify the checked-out", *skip)) or "negative" in json.dumps(step) or "upload-artifact" in step.get("uses", ""):
        continue
    step = json.loads(json.dumps(step).replace("${{ inputs.production }}", "false").replace(" --repeat", ""))
    if "run" in step: step["working-directory"] = HOME + ("/" + step["working-directory"] if "working-directory" in step else "")
    if title == "Install, remove and reinstall the package":
        print(step["run"]); step["run"] = "bun apps/engine/test/removal-rounds.ts apps/desktop/target/release/bundle"; print(step["run"]); step["timeout-minutes"] = 45
        steps.append(step); break
    steps.append(step)
else: raise SystemExit("the step is gone")
branch = "probe/ownmcp-end-programs"
whole = {"name": "the programs a removal ends", "on": {"push": {"branches": [branch]}}, "concurrency": {"group": branch, "cancel-in-progress": True}, "permissions": {"contents": "read"}, "env": flow["env"], "defaults": flow["defaults"],
  "jobs": {"removal": {"runs-on": "windows-latest", "timeout-minutes": 75, "strategy": {"fail-fast": False, "matrix": {"list": ["ownmcp-desktop|ownmcp-engine|ownmcp-stdio|ownmcp", "ownmcp-desktop|ownmcp-engine", "ownmcp-desktop"]}}, "env": job["env"], "steps": steps}}}
class D(yaml.SafeDumper):
    def ignore_aliases(self, _): return True
pathlib.Path(".github/workflows/ownmcp-end-programs.yml").write_text(yaml.dump(whole, Dumper=D, sort_keys=False, width=100000))
