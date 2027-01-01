import argparse
import pathlib
import subprocess
import sys
import tempfile
import unittest

import suite

SUITES = pathlib.Path("suites").resolve()

TESTS = '''import pathlib, sys, time
code = pathlib.Path("code.txt").read_text()
runs = pathlib.Path("runs.txt")
runs.write_text((runs.read_text() if runs.exists() else "") + "x")
if "hang" in code:
    time.sleep(60)
if "crash" in code:
    sys.exit("the file does not compile")
failed = [name for name, fails in (("keeps one", "one" not in code), ("keeps two", "two" not in code), ("flaky", len(runs.read_text()) == 2)) if fails]
for name in ("keeps one", "keeps two", "flaky"):
    print(f"(fail) {name} [1.20ms]" if name in failed else f"(pass) {name} [0.31ms]")
sys.exit(1 if failed else 0)
'''


def plant(faults, *command, files=(), limit=None):
    with tempfile.TemporaryDirectory() as folder:
        home = pathlib.Path(folder)
        (home / "code.txt").write_bytes(b"one two\r\n")
        (home / "tests.py").write_text(TESTS)
        (home / "faults.py").write_text(f"F = {faults!r}")
        start = f"import sys; sys.path.insert(0, {str(SUITES)!r}); import plant; plant.LIMIT = {limit or 30}; plant.main(*sys.argv[1:])"
        done = subprocess.run([sys.executable, "-c", start, "faults.py", "1/1", *command], cwd=folder, capture_output=True, text=True)
        assert (home / "code.txt").read_bytes() == b"one two\r\n"
        return done


TESTED = (sys.executable, "tests.py")
AS_TESTS = "(pass) keeps one [0.31ms]\n(pass) keeps two [0.31ms]\n(pass) flaky [0.31ms]\n"


class Faults(unittest.TestCase):
    def test_names_each_failed_test(self):
        done = plant({"both": ("code.txt", "one two", "three")}, *TESTED)
        self.assertEqual((done.returncode, done.stdout), (0, f"{AS_TESTS}caught  both\n        keeps one\n        keeps two\n        flaky (does not count, red in one of two runs)\n1 of 1 found\n"))

    def test_a_flaky_test_finds_nothing(self):
        done = plant({"unseen": ("code.txt", "\r\n", "\r\n\r\n")}, *TESTED)
        self.assertEqual((done.returncode, done.stdout.removeprefix(AS_TESTS).splitlines()[:2]), (1, ["MISSED  unseen", "        flaky (does not count, red in one of two runs)"]))

    def test_a_run_that_names_no_failed_test_finds_nothing(self):
        done = plant({"crash": ("code.txt", "one", "crash")}, *TESTED)
        self.assertEqual(done.returncode, 1)
        self.assertIn("MISSED  crash\n", done.stdout)
        self.assertIn("tests.py (does not count, not green without the fault)\n", done.stdout)
        self.assertIn("        the file does not compile\n0 of 1 found\n", done.stdout)

    def test_a_run_over_its_limit_finds_nothing(self):
        done = plant({"hang": ("code.txt", "one", "hang")}, *TESTED, limit=2)
        self.assertEqual((done.returncode, done.stdout.removeprefix(AS_TESTS)), (1, "HANGS   hang\n0 of 1 found\n"))

    def test_a_command_without_tests_is_one_test(self):
        done = plant({"seen": ("code.txt", "one", "x"), "unseen": ("code.txt", "two", "x"), "gone": ("code.txt", "three", "x")}, "grep", "-q", "one", "code.txt")
        self.assertEqual((done.returncode, done.stdout), (1, "caught  seen\n        grep -q one code.txt\nMISSED  unseen\nABSENT  gone\n        code.txt has the text 0 times\n1 of 3 found\n"))

    def test_adds_the_words_of_a_fault_to_the_command(self):
        done = plant({"seen": ("code.txt", "two", "x", "two", "code.txt"), "unseen": ("code.txt", "two", "x", "one", "code.txt")}, "grep", "-q")
        self.assertEqual([line.split()[0] for line in done.stdout.splitlines() if not line.startswith(" ")], ["caught", "MISSED", "1"])

    def test_shows_the_run_without_a_fault_and_stops_if_it_is_red(self):
        done = plant({"any": ("code.txt", "one", "x")}, "sh", "-c", "echo out; echo err >&2; exit 3")
        self.assertEqual((done.returncode, done.stdout), (1, "out\nerr\n"))
        self.assertIn("Without a fault, this fails: sh", done.stderr)

    def test_the_files_that_go_to_github_run_there(self):
        with tempfile.TemporaryDirectory() as folder:
            home = pathlib.Path(folder)
            (home / "given.py").write_text("F = {'seen': ('code.txt', 'one', 'x')}")
            runs, files = suite.planned(argparse.Namespace(suite="faults", faults=home / "given.py", run=["grep -q one code.txt"], parts=1))
            for file, content in files.items():
                (home / "probe" / file).parent.mkdir(parents=True, exist_ok=True)
                (home / "probe" / file).write_text(content)
            (home / "code").mkdir()
            (home / "code/code.txt").write_text("one\n")
            done = subprocess.run(["sh", "-c", runs[0]], cwd=home / "code", capture_output=True, text=True)
            self.assertEqual((len(runs), done.returncode, done.stdout.splitlines()[-1:]), (1, 0, ["1 of 1 found"]), done.stderr)

    def test_copies_use_the_same_rule(self):
        with tempfile.TemporaryDirectory() as folder:
            home = pathlib.Path(folder)
            (home / "bin").mkdir()
            (home / "bin/bun").write_text(f"#!/bin/sh\nexec {sys.executable} tests.py\n")
            (home / "bin/bun").chmod(0o755)
            repository = home / "repository"
            repository.mkdir()
            (repository / "code.txt").write_text("one two\n")
            (repository / "tests.py").write_text(TESTS.replace('("flaky", len(runs.read_text()) == 2)', '("flaky", False)'))
            subprocess.run(["git", "init", "-q"], cwd=repository, check=True)
            (home / "faults.py").write_text("FAULTS = [('seen', 'code.txt', 'one', 'x', 'a.test.ts'), ('unseen', 'code.txt', '\\n', '\\n\\n', 'a.test.ts')]")
            done = subprocess.run([sys.executable, SUITES / "plant_copies.py", repository, home / "faults.py"], env={"PATH": f"{home / 'bin'}:/usr/bin:/bin", "HOME": folder}, capture_output=True, text=True)
            self.assertEqual((done.returncode, done.stdout), (1, "without a fault: 3 green in a.test.ts\ncaught  seen\n        keeps one\nMISSED  unseen\n1 of 2 found\n"))
            self.assertEqual(list((home / ".cache/plant-copies").iterdir()), [])


if __name__ == "__main__":
    unittest.main()
