"""Run a desktop suite or checks of ownmcp/ownmcp on GitHub's runners.

python3 suite.py NAME REF SUITE [FILE...] [--system linux windows macos] [--project webkit chromium] [--parts N] [--replace]
python3 suite.py NAME REF test FILE... [--system linux windows macos]
python3 suite.py NAME REF checks --run COMMAND [--run COMMAND...]
python3 suite.py NAME REF faults --faults FILE --run COMMAND [--parts N] [--only NAME]...
python3 suite.py NAME --status
python3 suite.py NAME --remove   stops the run and deletes the branch

NAME    ends the branch name probe/ownmcp-suite-NAME
REF     a branch or a whole commit SHA of ownmcp/ownmcp
SUITE   e2e, interface, browser, executor, fixture or reader
test    runs the named files of `bun test` and nothing else. It installs no Chrome and no xvfb
checks  runs each COMMAND in a job of its own on Linux
faults  plants each fault of FILE alone and runs COMMAND, see suites/plant.py. FILE is the list of `plant-faults`, see suites/planted.py.
        An old text that does not fit REF stops the command before the push. --only takes the names of single faults
FILE    as the suite takes it: deletion.e2e.ts for e2e, cases/assistants.ts for interface, ./packages/browser/test/runner.ts for browser, executor, fixture and reader,
        apps/engine/src/faces.test.ts for test

The command writes the workflow with its slots, pushes the branch and prints the run. It needs a signed-in gh.
"""

import argparse
import concurrent.futures
import json
import pathlib
import re
import shlex
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "suites"))

import planted

HOME = "stickerdaniel/probes-tmp"
CODE = "ownmcp/ownmcp"
SYSTEMS = {"linux": "ubuntu-latest", "windows": "windows-latest", "macos": "macos-latest"}
SUITES = ("e2e", "interface", "browser", "executor", "fixture", "reader", "test")
SHA = re.compile(r"[0-9a-f]{40}")
NAME = re.compile(r"[a-z0-9][a-z0-9-]{0,39}")
FILE = re.compile(r"[\w./:-]+")


class Refused(Exception):
    pass


def output(*command, cwd=None):
    done = subprocess.run(command, cwd=cwd, capture_output=True, text=True)
    if done.returncode != 0:
        raise Refused(f"{' '.join(command[:3])}: {(done.stderr or done.stdout).strip()}")
    return done.stdout.strip()


def commit_of(ref, listed=None):
    if SHA.fullmatch(ref):
        return ref
    rows = (listed if listed is not None else output("git", "ls-remote", f"https://github.com/{CODE}", f"refs/heads/{ref}")).splitlines()
    if len(rows) != 1:
        raise Refused(f"{CODE} has no branch {ref}. Give a branch or a whole SHA.")
    return rows[0].split()[0]


def workflow(template, name, sha, suite, files=(), systems=("linux",), projects=(), parts=1):
    if not NAME.fullmatch(name):
        raise Refused(f"The name {name!r} has to match {NAME.pattern}.")
    wrong = [file for file in files if not FILE.fullmatch(file)]
    if wrong:
        raise Refused(f"These names are no files: {', '.join(wrong)}")
    if suite == "test" and not files:
        raise Refused("Name the files of `bun test`.")
    if projects and suite != "e2e":
        raise Refused(f"The suite {suite} has no projects.")
    if parts > 1 and suite not in ("e2e", "interface"):
        raise Refused(f"The suite {suite} has no parts.")
    values = {
        "NAME": f"ownmcp suite {name}",
        "BRANCH": f"probe/ownmcp-suite-{name}",
        "SHA": sha,
        "KIND": suite,
        "WORDS": json.dumps(list(files)),
        "SYSTEMS": json.dumps([SYSTEMS[system] for system in systems]),
        "PROJECTS": json.dumps(list(projects) or (["webkit", "chromium"] if suite == "e2e" else ["none"])),
        "PARTS": json.dumps([f"{part}/{parts}" for part in range(1, parts + 1)]),
    }
    return re.sub(r"\b(?:" + "|".join(values) + r")\b", lambda found: values[found[0]], template)


def checks(template, name, sha, runs):
    if not NAME.fullmatch(name):
        raise Refused(f"The name {name!r} has to match {NAME.pattern}.")
    if not runs:
        raise Refused("Give a command with --run.")
    values = {"NAME": f"ownmcp suite {name}", "BRANCH": f"probe/ownmcp-suite-{name}", "SHA": sha, "INDEXES": json.dumps(list(range(len(runs))))}
    return re.sub(r"\b(?:" + "|".join(values) + r")\b", lambda found: values[found[0]], template)


def fetched(sha, file):
    try:
        with urllib.request.urlopen(f"https://raw.githubusercontent.com/{CODE}/{sha}/{urllib.parse.quote(file)}", timeout=30) as answer:
            return answer.read()
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return None
        raise Refused(f"GitHub answers {error.code} for {file}.") from error
    except OSError as error:
        raise Refused(f"{file} cannot be read from GitHub: {error}") from error


def fitting(faults, sha, fetch=fetched):
    files = list(dict.fromkeys(file for fault in faults for file, _, _ in fault.changes))
    with tempfile.TemporaryDirectory() as folder, concurrent.futures.ThreadPoolExecutor(8) as pool:
        for file, content in zip(files, pool.map(lambda file: fetch(sha, file), files)):
            if content is not None:
                path = pathlib.Path(folder, file)
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(content)
        planted.fitting(folder, faults)


def planned(options, sha, fetch=fetched):
    if options.suite == "checks":
        return options.run, {}
    if options.faults is None or len(options.run) != 1:
        raise Refused("The faults need --faults FILE and one --run COMMAND.")
    try:
        faults = planted.read(options.faults, options.only)
        fitting(faults, sha, fetch)
    except planted.Unfit as error:
        raise Refused(error) from error
    parts = min(options.parts, len(faults))
    only = "".join(f"--only {shlex.quote(name)} " for name in options.only)
    plant = lambda part: f"python3 ../probe/suites/plant.py {only}../probe/faults.py {part}/{parts} {options.run[0]}"
    return [plant(part) for part in range(1, parts + 1)], {"faults.py": pathlib.Path(options.faults).read_text(), **{file: (HERE / file).read_text() for file in ("suites/plant.py", "suites/planted.py", "suites/verdict.py")}}


def launch(options):
    branch = f"probe/ownmcp-suite-{options.name}"
    sha = commit_of(options.ref)
    added = {}
    if options.suite in ("checks", "faults"):
        runs, added = planned(options, sha)
        added["checks.json"] = json.dumps(runs, indent=2) + "\n"
        text = checks((HERE / "suites/checks.yml").read_text(), options.name, sha, runs)
    else:
        text = workflow((HERE / "suites/desktop.yml").read_text(), options.name, sha, options.suite, options.files, options.system, options.project, options.parts)
    with tempfile.TemporaryDirectory() as folder:
        output("gh", "repo", "clone", HOME, folder, "--", "-q", "--depth=1")
        if output("git", "ls-remote", "origin", f"refs/heads/{branch}", cwd=folder) and not options.replace:
            raise Refused(f"{branch} exists. Add --replace to stop its run and start this one.")
        output("git", "checkout", "-q", "-b", branch, cwd=folder)
        flows = pathlib.Path(folder, ".github/workflows")
        for file in flows.iterdir():
            if file.name != "guard.yml":
                file.unlink()
        path = flows / f"ownmcp-suite-{options.name}.yml"
        path.write_text(text)
        for file, content in added.items():
            pathlib.Path(folder, file).parent.mkdir(exist_ok=True)
            pathlib.Path(folder, file).write_text(content)
        print(output(sys.executable, str(HERE / "slots.py"), "--write", "--branch", branch, str(path.relative_to(folder)), cwd=folder))
        output("git", "add", "-A", cwd=folder)
        output("git", "-c", "commit.gpgsign=false", "commit", "-q", "-m", f"ci(probe): Run {options.suite} for {options.name}", cwd=folder)
        sha = output("git", "rev-parse", "HEAD", cwd=folder)
        output("git", "push", "-q", "--force", "origin", branch, cwd=folder)
    for _ in range(12):
        time.sleep(5)
        runs = jobs_of(branch)
        if runs:
            print(runs[0])
            return
    raise Refused(f"{branch} is pushed, and GitHub shows no run after 60 s.")


QUERY = """query($owner: String!, $name: String!, $branch: String!) { repository(owner: $owner, name: $name) { ref(qualifiedName: $branch) { target { ... on Commit {
  checkSuites(first: 20) { nodes { workflowRun { url } checkRuns(first: 100, filterBy: {checkType: LATEST}) { nodes { name status conclusion } } } } } } } } }"""


def jobs_of(branch):
    owner, name = HOME.split("/")
    answer = json.loads(output("gh", "api", "graphql", "-f", f"query={QUERY}", "-f", f"owner={owner}", "-f", f"name={name}", "-f", f"branch=refs/heads/{branch}"))
    ref = answer["data"]["repository"]["ref"]
    if ref is None:
        raise Refused(f"{HOME} has no branch {branch}.")
    rows = []
    for one in ref["target"]["checkSuites"]["nodes"]:
        if one["workflowRun"]:
            rows.append(one["workflowRun"]["url"])
            rows += [f"  {job['conclusion'] or job['status']} {job['name']}" for job in one["checkRuns"]["nodes"]]
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("name")
    parser.add_argument("ref", nargs="?")
    parser.add_argument("suite", nargs="?", choices=(*SUITES, "checks", "faults"))
    parser.add_argument("files", nargs="*")
    parser.add_argument("--system", nargs="+", choices=SYSTEMS, default=["linux"])
    parser.add_argument("--project", nargs="+", default=[])
    parser.add_argument("--parts", type=int, default=1)
    parser.add_argument("--run", action="append", default=[])
    parser.add_argument("--faults")
    parser.add_argument("--only", action="append", default=[])
    parser.add_argument("--replace", action="store_true")
    parser.add_argument("--status", action="store_true")
    parser.add_argument("--remove", action="store_true")
    options = parser.parse_intermixed_args()
    try:
        if options.status:
            print("\n".join(jobs_of(f"probe/ownmcp-suite-{options.name}")))
        elif options.remove:
            branch = f"probe/ownmcp-suite-{options.name}"
            for row in jobs_of(branch):
                if row.startswith("http"):
                    subprocess.run(["gh", "run", "cancel", row.rsplit("/", 1)[1], "--repo", HOME], capture_output=True)
            output("gh", "api", "-X", "DELETE", f"repos/{HOME}/git/refs/heads/{branch}")
        elif options.suite is None:
            parser.error("give REF and SUITE")
        else:
            launch(options)
    except Refused as error:
        sys.exit(f"suite.py: {error}")


if __name__ == "__main__":
    main()
