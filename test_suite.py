import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import textwrap
import unittest

import slots
import suite

TEMPLATE = pathlib.Path("suites/desktop.yml").read_text()
COMMIT = "a" * 40


def flow(kind, **given):
    return suite.workflow(TEMPLATE, "try", COMMIT, kind, **given)


class Suite(unittest.TestCase):
    def test_every_suite_gets_a_slot(self):
        for kind in suite.SUITES:
            text = flow(kind, files=["a.test.ts"], systems=tuple(suite.SYSTEMS))
            stamped = slots.stamp(text, "suite.yml", "probe/ownmcp-suite-try", None)
            self.assertEqual(slots.problems("suite.yml", "probe/ownmcp-suite-try", lambda _: stamped), [])

    def test_the_workflow_holds_the_inputs(self):
        text = flow("e2e", files=["deletion.e2e.ts"], systems=["macos"], projects=["webkit"], parts=2)
        for line in (f'REF: "{COMMIT}"', 'SUITE: "e2e"', "FILES: '[\"deletion.e2e.ts\"]'", 'system: ["macos-latest"]', 'project: ["webkit"]', 'part: ["1/2", "2/2"]', "branches: [probe/ownmcp-suite-try]"):
            self.assertIn(line, text)

    def test_e2e_runs_in_both_browsers_by_default(self):
        self.assertIn(f"project: {json.dumps(['webkit', 'chromium'])}", flow("e2e"))

    def test_each_project_installs_the_browser_that_it_needs(self):
        script = textwrap.dedent(flow("e2e").split("- name: Install the browser of Playwright\n")[1].split("run: |\n")[1].split("      - name:")[0])
        for project, browser in (("webkit", "webkit"), ("webkit-macos", "webkit"), ("chromium-macos", "chromium"), ("webkit-release", "webkit"), ("none", "chromium")):
            done = subprocess.run([shutil.which("bash"), "-euc", f'bunx() {{ echo "$*"; }}\n{script}'], env={"PATH": "/usr/bin:/bin", "RUNNER_OS": "macOS", "PROJECT": project}, capture_output=True, text=True)
            self.assertEqual(done.stdout, f"playwright install {browser}\n", done.stderr)

    def test_named_browser_files_run_with_the_options_of_the_commit(self):
        script = textwrap.dedent(flow("browser").split("- name: Run the suite\n")[1].split("run: |\n")[1].split("      - name:")[0])
        for options in ("--timeout 300000 --max-concurrency 4", "--timeout 300000"):
            with tempfile.TemporaryDirectory() as folder:
                home = pathlib.Path(folder)
                (home / "package.json").write_text(json.dumps({"scripts": {"e2e:browser": f"bun test {options} ./installed.ts ./sign-in.ts"}}))
                for name, body in (("bun", 'echo "bun $*"'), ("git", "echo commit")):
                    (home / name).write_text(f"#!/bin/sh\n{body}\n")
                    (home / name).chmod(0o755)
                done = subprocess.run(["bash", "-eo", "pipefail", "-c", script], cwd=folder, env={"PATH": f"{folder}:/usr/bin:/bin", "RUNNER_OS": "macOS", "SUITE": "browser", "FILES": '["./sign-in.ts"]'}, capture_output=True, text=True)
                self.assertEqual((done.returncode, done.stdout.splitlines()[-1]), (0, f"bun test {options} ./sign-in.ts"), done.stderr)

    def test_the_suites_of_the_recorder_jobs_run_as_in_ci(self):
        script = textwrap.dedent(flow("recorder").split("- name: Run the suite\n")[1].split("run: |\n")[1].split("      - name:")[0])
        desktop = "-a -s -screen 0 1280x1024x24 -noreset"
        for kind, files, command in (
            ("runner", "[]", f"{desktop} bun run e2e:runner"),
            ("recorder", "[]", f"{desktop} bun run e2e:recorder"),
            ("sign-in", "[]", f"{desktop} bash .github/with-openbox.sh bun run e2e:sign-in"),
            ("recorder", '["./recorder.ts"]', f"{desktop} bun test --timeout 120000 ./recorder.ts"),
            ("sign-in", '["./sign-in.ts"]', f"{desktop} bash .github/with-openbox.sh bun test --timeout 300000 --max-concurrency 4 ./sign-in.ts"),
        ):
            with self.subTest(kind=kind, files=files), tempfile.TemporaryDirectory() as folder:
                for name in ("xvfb-run", "git"):
                    pathlib.Path(folder, name).write_text('#!/bin/sh\necho "$*"\n')
                    pathlib.Path(folder, name).chmod(0o755)
                done = subprocess.run(["bash", "-eo", "pipefail", "-c", script], cwd=folder, env={"PATH": f"{folder}:/usr/bin:/bin", "RUNNER_OS": "Linux", "SUITE": kind, "FILES": files}, capture_output=True, text=True)
                self.assertEqual((done.returncode, done.stdout.splitlines()[-1]), (0, command), done.stderr)

    def test_refuses_what_the_suite_cannot_take(self):
        for kind, given in (("browser", {"parts": 2}), ("interface", {"projects": ["webkit"]}), ("e2e", {"files": ["a.ts'; id"]}), ("test", {}), ("test", {"files": ["a.test.ts"], "parts": 2})):
            with self.assertRaises(suite.Refused):
                flow(kind, **given)

    def test_each_check_gets_a_job_with_a_slot(self):
        text = suite.checks(pathlib.Path("suites/checks.yml").read_text(), "try", COMMIT, ["bun run typecheck", "bun run lint"])
        self.assertIn("index: [0, 1]", text)
        self.assertIn('system: ["ubuntu-latest"]', text)
        stamped = slots.stamp(text, "suite.yml", "probe/ownmcp-suite-try", None)
        self.assertEqual(slots.problems("suite.yml", "probe/ownmcp-suite-try", lambda _: stamped), [])

    def test_checks_run_on_the_named_systems(self):
        text = suite.checks(pathlib.Path("suites/checks.yml").read_text(), "try", COMMIT, ["bun run typecheck"], ["windows", "macos"])
        self.assertIn('system: ["windows-latest", "macos-latest"]', text)
        self.assertIn("runs-on: ${{ matrix.system }}", text)
        stamped = slots.stamp(text, "suite.yml", "probe/ownmcp-suite-try", None)
        self.assertEqual(slots.problems("suite.yml", "probe/ownmcp-suite-try", lambda _: stamped), [])

    def test_refuses_an_option_that_would_do_nothing(self):
        for words in ("checks a.test.ts --run true", "checks --run true --parts 2", "checks --run true --only x", "checks --run true --project webkit", "faults --faults f.py --run true a.test.ts", "test a.test.ts --run true", "e2e --faults f.py"):
            with self.assertRaisesRegex(suite.Refused, "takes no "):
                suite.fit(suite.asked(["try", "main", *words.split()]))
        for words in ("checks --run true --system windows", "faults --faults f.py --run true --parts 2 --only x --system macos", "e2e a.e2e.ts --project webkit --parts 2"):
            suite.fit(suite.asked(["try", "main", *words.split()]))

    def test_refuses_a_commit_that_github_lacks(self):
        with self.assertRaisesRegex(suite.Refused, COMMIT):
            suite.commit_of(COMMIT, known=lambda sha: False)
        self.assertEqual(suite.commit_of(COMMIT, known=lambda sha: sha == COMMIT), COMMIT)

    def test_refuses_a_branch_that_the_code_lacks(self):
        with self.assertRaises(suite.Refused):
            suite.commit_of("missing", "")
        self.assertEqual(suite.commit_of("main", f"{COMMIT}\trefs/heads/main"), COMMIT)


if __name__ == "__main__":
    unittest.main()
