"""Run a desktop suite of ownmcp/ownmcp on GitHub's runners.

python3 suite.py NAME REF SUITE [FILE...] [--system linux windows macos] [--project webkit chromium] [--parts N] [--replace]
python3 suite.py NAME --remove

NAME    ends the branch name probe/ownmcp-suite-NAME
REF     a branch or a whole commit SHA of ownmcp/ownmcp
SUITE   e2e, interface, browser, executor or fixture
FILE    as the suite takes it: deletion.e2e.ts for e2e, cases/assistants.ts for interface, ./packages/browser/test/runner.ts for the others

The command writes the workflow with its slots, pushes the branch and prints the run. It needs a signed-in gh.
"""

import argparse
import json
import pathlib
import re
import subprocess
import sys
import tempfile
import time

HOME = "stickerdaniel/probes-tmp"
CODE = "ownmcp/ownmcp"
SYSTEMS = {"linux": "ubuntu-latest", "windows": "windows-latest", "macos": "macos-latest"}
SUITES = ("e2e", "interface", "browser", "executor", "fixture")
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


def launch(options):
    here = pathlib.Path(__file__).resolve().parent
    branch = f"probe/ownmcp-suite-{options.name}"
    text = workflow((here / "suites/desktop.yml").read_text(), options.name, commit_of(options.ref), options.suite, options.files, options.system, options.project, options.parts)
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
        print(output(sys.executable, str(here / "slots.py"), "--branch", branch, str(path.relative_to(folder)), cwd=folder))
        output("git", "add", "-A", cwd=folder)
        output("git", "-c", "commit.gpgsign=false", "commit", "-q", "-m", f"ci(probe): Run {options.suite} for {options.name}", cwd=folder)
        sha = output("git", "rev-parse", "HEAD", cwd=folder)
        output("git", "push", "-q", "--force", "origin", branch, cwd=folder)
    for _ in range(20):
        time.sleep(3)
        runs = json.loads(output("gh", "run", "list", "--repo", HOME, "--branch", branch, "--commit", sha, "--json", "url"))
        if runs:
            print(runs[0]["url"])
            return
    raise Refused(f"{branch} is pushed, and GitHub shows no run after 60 s.")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("name")
    parser.add_argument("ref", nargs="?")
    parser.add_argument("suite", nargs="?", choices=SUITES)
    parser.add_argument("files", nargs="*")
    parser.add_argument("--system", nargs="+", choices=SYSTEMS, default=["linux"])
    parser.add_argument("--project", nargs="+", default=[])
    parser.add_argument("--parts", type=int, default=1)
    parser.add_argument("--replace", action="store_true")
    parser.add_argument("--remove", action="store_true")
    options = parser.parse_intermixed_args()
    try:
        if options.remove:
            output("gh", "api", "-X", "DELETE", f"repos/{HOME}/git/refs/heads/probe/ownmcp-suite-{options.name}")
        elif options.suite is None:
            parser.error("give REF and SUITE")
        else:
            launch(options)
    except Refused as error:
        sys.exit(f"suite.py: {error}")


if __name__ == "__main__":
    main()
