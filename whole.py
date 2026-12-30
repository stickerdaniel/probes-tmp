import sys, yaml
class Text(yaml.SafeDumper): pass
Text.add_representer(str, lambda d, s: d.represent_scalar("tag:yaml.org,2002:str", s, style="|" if "\n" in s else None))
Text.ignore_aliases = lambda *_: True
source, sha, branch = sys.argv[1:]
release = yaml.safe_load(open(source))
job = release["jobs"]["package_windows"]
steps = []
for step in job["steps"]:
    if step.get("name", "").startswith("Verify the checked-out"): continue
    if step.get("uses", "").startswith("actions/checkout"): step = {**step, "with": {"repository": "ownmcp/ownmcp", "ref": sha, "persist-credentials": False}}
    if step.get("uses", "").startswith("actions/upload-artifact"): step = {**step, "with": {**step["with"], "retention-days": 2}}
    steps.append(step)
out = {"package": {"name": "package windows", "runs-on": job["runs-on"], "timeout-minutes": 90, "env": job["env"], "steps": steps}}
text = yaml.dump({"name": branch.split("/")[-1], "on": {"push": {"branches": [branch]}}, "permissions": {"contents": "read"}, "concurrency": {"group": branch, "cancel-in-progress": True}, "env": release["env"], "defaults": release["defaults"], "jobs": out}, Dumper=Text, sort_keys=False, width=100000)
print(text.replace("'on':", "on:", 1))
