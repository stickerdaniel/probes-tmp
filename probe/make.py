import sys, yaml
release, sha, target, *wanted = sys.argv[1:]
source = yaml.safe_load(open(release))
checkout = {"uses": "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1", "with": {"repository": "ownmcp/ownmcp", "ref": sha, "persist-credentials": False}}
own = {"uses": checkout["uses"], "with": {"path": "probe-source", "persist-credentials": False}}
bun = {"uses": "oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6", "with": {"bun-version": "1.4.5", "no-cache": True}}
native = [
    {"run": "bun install --frozen-lockfile --ignore-scripts"},
    {"name": "native", "run": "ln -s \"$PWD\" /Users/runner/o; cd /Users/runner/o; bun packages/sqlcipher/build.ts build > /tmp/sqlcipher.txt 2>&1 & (cd /Users/runner/o; bun packages/icu/build.ts fetch && bun packages/icu/build.ts build); icu=$?; wait; tail -3 /tmp/sqlcipher.txt; exit $icu"},
]
def upload(name, path): return {"uses": "actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9", "if": "always()", "with": {"name": name, "path": path}}
systems = ["macos-15", "macos-26", "xcode-27"]
log = lambda name, command: {"name": name, "if": "${{ !cancelled() }}", "run": f"mkdir -p \"$RUNNER_TEMP/results\"; set -o pipefail; {command} 2>&1 | tee \"$RUNNER_TEMP/results/{name}.txt\""}
jobs = {}
deep = {"uses": checkout["uses"], "with": {**checkout["with"], "fetch-depth": 0}}
first = [log("first-account", "cp probe-source/probe/first-account.ts apps/engine/test/ && HOME=$(mktemp -d /tmp/ownmcp-first-XXXX) bun apps/engine/test/first-account.ts")]
static = [log("typecheck", "bun run typecheck"), log("lint", "bun run lint"), log("boundaries", "bun run check:boundaries")]
jobs["keychain"] = {"strategy": {"fail-fast": False, "matrix": {"os": systems}}, "runs-on": "${{ matrix.os }}", "timeout-minutes": 18, "steps": [deep, own, bun, *native,
    log("keychain", "bun test --timeout 60000 packages/mirror/credential-darwin.test.ts"),
    log("race-log", "bash probe-source/probe/race.sh \"$PWD\" \"$RUNNER_TEMP/results\""), *first,
    upload("keychain-${{ matrix.os }}", "${{ runner.temp }}/results")]}
jobs["static"] = {"runs-on": "macos-26", "timeout-minutes": 15, "steps": [checkout, bun, {"run": "bun install --frozen-lockfile --ignore-scripts"}, *static, upload("static", "${{ runner.temp }}/results")]}
jobs["faults"] = {"strategy": {"fail-fast": False, "matrix": {"part": [0, 1, 2]}}, "runs-on": "macos-26", "timeout-minutes": 18, "steps": [checkout, bun, *native, own,
    log("faults-log", "PARTS=3 PART=${{ matrix.part }} bash probe-source/probe/faults.sh \"$PWD\" \"$RUNNER_TEMP/results\""), upload("faults-${{ matrix.part }}", "${{ runner.temp }}/results")]}
jobs["suites"] = {"strategy": {"fail-fast": False, "matrix": {"part": ["packages/mirror", "apps/engine/src", "apps/engine/test"]}}, "runs-on": "macos-26", "timeout-minutes": 25, "steps": [checkout, bun, *native,
    {"run": "bun packages/mirror/selection.ts check packages/sqlcipher/build/*/build-record.json"},
    {"run": "bun run --cwd apps/desktop build || true"},
    log("suite", "bun test --timeout 60000 ./${{ matrix.part }}"), {"id": "n", "if": "always()", "run": "echo name=$(echo '${{ matrix.part }}' | tr / -) >> $GITHUB_OUTPUT"}, upload("suite-${{ steps.n.outputs.name }}", "${{ runner.temp }}/results")]}
def ported(job, fault=False):
    steps = []
    for step in job["steps"]:
        name = step.get("name", "")
        if step.get("uses", "").startswith("actions/checkout"): steps += [checkout, own]; continue
        if name == "Verify the checked-out candidate": continue
        if step.get("uses", "").startswith("actions/upload-artifact"): continue
        steps.append(step)
    return {**{k: v for k, v in job.items() if k not in ("needs", "if", "steps")}, "steps": steps}
package = ported(source["jobs"]["package_macos"])
end = next(i for i, s in enumerate(package["steps"]) if s.get("name") == "Check mirror handle lifetimes on the installed engine")
package["steps"] = package["steps"][: end + 1]
package["steps"][end] = log("lifecycle", package["steps"][end]["run"].replace("${{ runner.os == 'Linux' && 'dbus-run-session --' || '' }} ", ""))
package["steps"].append(upload("package", "${{ runner.temp }}/results"))
jobs["package"] = package
drill = ported(source["jobs"]["drill"])
drill["strategy"] = {"fail-fast": False, "matrix": {"fault": ["none"]}}
at = next(i for i, s in enumerate(drill["steps"]) if "bun install" in s.get("run", ""))
drill["steps"].insert(at + 1, {"name": "Plant the fault", "if": "matrix.fault == 'own-item'", "run": "cp probe-source/probe/own-item.ts packages/mirror/credential-darwin.ts"})
drill["steps"][-1] = log("drill", drill["steps"][-1]["run"])
drill["steps"].append(upload("drill-${{ matrix.fault }}", "${{ runner.temp }}/results"))
jobs["drill"] = drill
yaml.safe_dump({"name": "macos store", "on": {"push": {"branches": ["probe/ownmcp-macos-store"]}}, "permissions": {"contents": "read"}, "env": source["env"], "defaults": source["defaults"], "jobs": {name: job for name, job in jobs.items() if not wanted or name in wanted}}, open(target, "w"), sort_keys=False, width=4000)
