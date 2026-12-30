import re, sys, yaml
class Text(yaml.SafeDumper): pass
Text.add_representer(str, lambda d, s: d.represent_scalar("tag:yaml.org,2002:str", s, style="|" if "\n" in s else None))
Text.ignore_aliases = lambda *_: True
source, sha = sys.argv[1:3]
release = yaml.safe_load(open(source))
jobs = release["jobs"]
drop = ("Verify the checked-out", "Compare the addon digest", "Compare the ICU library and data", "Bundle the negative package", "Run the installed store", "Run the mirror suite", "Check the installed ICU", "Build stored search", "Check mirror handle", "Sign an assistant in", "Install, update and withdraw", "Quit the app", "Run the installed command", "Record the makensis", "Record the size")
out = {}
for system in ("windows", "linux", "macos"):
    job = jobs[f"package_{system}"]
    steps = []
    for step in jobs["package_macos"]["steps"]:
        name = step.get("name", "")
        if name.startswith("Read the installed engine's store"): break
        if name.startswith(drop) or step.get("with", {}).get("name", "").startswith(("negative", "positive")): continue
        if step.get("uses", "").startswith("actions/checkout"): step = {**step, "with": {"repository": "ownmcp/ownmcp", "ref": sha, "persist-credentials": False}}
        if name.startswith(("Connect a browser", "Install, remove and")):
            log = "extension" if name.startswith("Connect") else "installed"
            step = {**step, "if": "${{ !cancelled() }}", "run": f'code=0\n{step["run"]} > {log}.log 2>&1 || code=$?\ncat {log}.log\ntext=$( (grep -aE "^(FAIL|OPEN extension|Error|error)" {log}.log | cut -c1-900; grep -aE "^PASS (extension|update)" {log}.log | cut -c1-260; [ $code = 0 ] || tail -5 {log}.log | cut -c1-600) | sed "s/%/%25/g" | awk \'BEGIN{{ORS="%0A"}}1\')\necho "::notice title={log} {system} exit $code::$text"\nexit $code\n'}
        elif "run" in step: step = {**step, "run": step["run"].replace(" --repeat", "")}
        steps.append(step)
    connect = [s for s in steps if s.get("name", "").startswith("Connect a browser")]
    if system == "windows" or True:
        rest = [s for s in steps if s not in connect]
        at = next(i for i, s in enumerate(rest) if s.get("name", "").startswith("Install, remove and"))
        node = [s for s in rest if s.get("uses", "").startswith("actions/setup-node")]
        rest = [s for s in rest if s not in node]
        at = next(i for i, s in enumerate(rest) if s.get("name", "").startswith("Install, remove and"))
        steps = rest[:at] + node + connect + rest[at:]
    out[system] = {"name": f"extension on {system}", "runs-on": job["runs-on"], "timeout-minutes": 75, "env": job["env"], "steps": steps}
print(yaml.dump({"name": "extension installed", "on": {"push": {"branches": ["probe/ownmcp-extension-installed"]}}, "permissions": {"contents": "read"}, "concurrency": {"group": "probe/ownmcp-extension-installed", "cancel-in-progress": True}, "env": release["env"], "defaults": release["defaults"], "jobs": out}, Dumper=Text, sort_keys=False, width=100000))
