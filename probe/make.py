import sys, yaml
release, sha, target, *wanted = sys.argv[1:]
source = yaml.safe_load(open(release))
checkout = {"uses": "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1", "with": {"repository": "ownmcp/ownmcp", "ref": sha, "persist-credentials": False}}
own = {"uses": checkout["uses"], "with": {"path": "probe-source", "persist-credentials": False}}
def upload(name): return {"uses": "actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9", "if": "always()", "with": {"name": name, "path": "${{ runner.temp }}/results"}}
log = lambda name, command: {"name": name, "if": "${{ !cancelled() }}", "run": f"mkdir -p \"$RUNNER_TEMP/results\"; set -o pipefail; {{ {command}; }} 2>&1 | tee \"$RUNNER_TEMP/results/{name}.txt\""}
skipped = ["Verify the checked-out candidate", "Bundle the negative package without the addon", "Check that only the positive package holds the addon, once, at its member path"]
def ported(job, keep):
    steps = []
    for step in job["steps"]:
        name = step.get("name", "")
        if step.get("uses", "").startswith("actions/checkout"): steps += [checkout, own]; continue
        if name in skipped or step.get("uses", "").startswith("actions/upload-artifact") or not keep(name, step): continue
        steps.append(dict(step))
    return {**{k: v for k, v in job.items() if k not in ("needs", "if", "steps")}, "steps": steps}
jobs = {}
late = ["Download the dependencies of the positive DEB", "Install, remove and reinstall the package", "Run the installed command and stdio entry from unrelated directories", "Install the Secret Service for the installed lifecycle"]
for system in ["macos", "windows", "linux"]:
    job = source["jobs"][f"package_{system}"]
    names = [s.get("name", "") for s in job["steps"]]
    after = names.index("Check that only the positive package holds the addon, once, at its member path")
    allowed = set(names[:after]) | set(late)
    ported_job = ported(job, lambda name, step: name in allowed and not step.get("uses", "").startswith("actions/setup-node"))
    for step in ported_job["steps"]:
        name = step.get("name", "")
        if name.startswith("Check the ad hoc signature"): step["run"] = "bun scripts/release/seal.ts apps/desktop/target/release/bundle/dmg/*.dmg"
        if name in late[1:3]:
            step.update(log("installed" if name == late[1] else "command", step["run"]))
    if system == "macos": ported_job["steps"].append(log("signature", "bash probe-source/probe/signature.sh apps/desktop/target/release/bundle/dmg/*.dmg docs/guides"))
    if system == "windows":
        place = "D:\\a\\ownmcp\\ownmcp"
        steps = ported_job["steps"]
        for step in steps[2:]:
            if "run" in step: step["working-directory"] = place + ("\\" + step["working-directory"].replace("/", "\\") if "working-directory" in step else "")
        steps.insert(2, {"name": "Use the folder of the product's own runs", "run": "mkdir -p /d/a/ownmcp && cp -r \"$GITHUB_WORKSPACE\" /d/a/ownmcp/ownmcp"})
    ported_job["steps"].append(upload(f"package-{system}"))
    jobs[f"package_{system}"] = ported_job
drill = ported(source["jobs"]["drill"], lambda name, step: True)
for step in drill["steps"]:
    if step.get("name", "").startswith("Build 0.1.0 and the update"):
        head = "for version in 0.1.0 \"$DRILL_NEXT\"; do\n"
        assert head in step["run"]
        step["run"] = step["run"].replace(head, head + "  [ \"$version\" = 0.1.0 ] || echo 'This line came with the update.' >> ../../docs/guides/local.md\n")
drill["steps"][-1] = log("drill", drill["steps"][-1]["run"])
drill["steps"] += [log("updated", "bash probe-source/probe/updated.sh docs/guides"), upload("drill")]
jobs["drill"] = drill
yaml.safe_dump({"name": "installed guides", "on": {"push": {"branches": ["probe/ownmcp-guides"]}}, "permissions": {"contents": "read"}, "env": source["env"], "defaults": source["defaults"], "jobs": {name: job for name, job in jobs.items() if not wanted or name in wanted}}, open(target, "w"), sort_keys=False, width=4000)
