import json
import pathlib
import subprocess
import sys
import tempfile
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
            text = flow(kind, systems=tuple(suite.SYSTEMS))
            stamped = slots.stamp(text, "suite.yml", "probe/ownmcp-suite-try", None)
            self.assertEqual(slots.problems("suite.yml", "probe/ownmcp-suite-try", lambda _: stamped), [])

    def test_the_workflow_holds_the_inputs(self):
        text = flow("e2e", files=["deletion.e2e.ts"], systems=["macos"], projects=["webkit"], parts=2)
        for line in (f'REF: "{COMMIT}"', 'SUITE: "e2e"', "FILES: '[\"deletion.e2e.ts\"]'", 'system: ["macos-latest"]', 'project: ["webkit"]', 'part: ["1/2", "2/2"]', "branches: [probe/ownmcp-suite-try]"):
            self.assertIn(line, text)

    def test_e2e_runs_in_both_browsers_by_default(self):
        self.assertIn(f"project: {json.dumps(['webkit', 'chromium'])}", flow("e2e"))

    def test_refuses_what_the_suite_cannot_take(self):
        for kind, given in (("browser", {"parts": 2}), ("interface", {"projects": ["webkit"]}), ("e2e", {"files": ["a.ts'; id"]})):
            with self.assertRaises(suite.Refused):
                flow(kind, **given)

    def test_each_check_gets_a_job_with_a_slot(self):
        text = suite.checks(pathlib.Path("suites/checks.yml").read_text(), "try", COMMIT, ["bun run typecheck", "bun run lint"])
        self.assertIn("index: [0, 1]", text)
        stamped = slots.stamp(text, "suite.yml", "probe/ownmcp-suite-try", None)
        self.assertEqual(slots.problems("suite.yml", "probe/ownmcp-suite-try", lambda _: stamped), [])

    def test_plant_names_the_missed_fault(self):
        with tempfile.TemporaryDirectory() as folder:
            home = pathlib.Path(folder)
            (home / "code.txt").write_text("one two\n")
            (home / "faults.py").write_text("F = {'seen': ('code.txt', 'one', 'x'), 'unseen': ('code.txt', 'two', 'x'), 'gone': ('code.txt', 'three', 'x')}")
            done = subprocess.run([sys.executable, pathlib.Path("suites/plant.py").resolve(), "faults.py", "1/1", "grep", "-q", "one", "code.txt"], cwd=folder, capture_output=True, text=True)
            self.assertEqual((done.returncode, [line.split()[0] for line in done.stdout.splitlines()]), (1, ["caught", "MISSED", "ABSENT"]))
            self.assertEqual((home / "code.txt").read_text(), "one two\n")

    def test_plant_adds_the_words_of_a_fault_to_the_command(self):
        with tempfile.TemporaryDirectory() as folder:
            home = pathlib.Path(folder)
            (home / "code.txt").write_text("one two\n")
            (home / "faults.py").write_text("F = {'seen': ('code.txt', 'two', 'x', 'two', 'code.txt'), 'unseen': ('code.txt', 'two', 'x', 'one', 'code.txt')}")
            done = subprocess.run([sys.executable, pathlib.Path("suites/plant.py").resolve(), "faults.py", "1/1", "grep", "-q"], cwd=folder, capture_output=True, text=True)
            self.assertEqual([line.split()[0] for line in done.stdout.splitlines()], ["caught", "MISSED"])

    def test_plant_shows_the_output_of_the_run_without_a_fault(self):
        with tempfile.TemporaryDirectory() as folder:
            home = pathlib.Path(folder)
            (home / "code.txt").write_text("one two\n")
            (home / "faults.py").write_text("F = {'any': ('code.txt', 'one', 'x')}")
            command = [sys.executable, pathlib.Path("suites/plant.py").resolve(), "faults.py", "1/1"]
            red = subprocess.run([*command, "sh", "-c", "echo out; echo err >&2; exit 3"], cwd=folder, capture_output=True, text=True)
            self.assertEqual((red.returncode, red.stdout), (1, "out\n"))
            self.assertIn("err\nWithout a fault, this fails: sh", red.stderr)
            green = subprocess.run([*command, "grep", "one", "code.txt"], cwd=folder, capture_output=True, text=True)
            self.assertEqual((green.returncode, green.stdout), (0, "one two\ncaught  any\n"))

    def test_refuses_a_branch_that_the_code_lacks(self):
        with self.assertRaises(suite.Refused):
            suite.commit_of("missing", "")
        self.assertEqual(suite.commit_of("main", f"{COMMIT}\trefs/heads/main"), COMMIT)


if __name__ == "__main__":
    unittest.main()
