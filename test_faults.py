import argparse
import os
import pathlib
import shlex
import shutil
import subprocess
import sys
import tempfile
import unittest

import suite
from suite import planted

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


def plant(faults, *command, limit=None, only=()):
    with tempfile.TemporaryDirectory() as folder:
        home = pathlib.Path(folder)
        (home / "code.txt").write_bytes(b"one two\r\n")
        (home / "tests.py").write_text(TESTS)
        (home / "faults.py").write_text(f"F = {faults!r}")
        start = f"import sys; sys.path.insert(0, {str(SUITES)!r}); import plant; plant.LIMIT = {limit or 30}; plant.main(*sys.argv[1:])"
        done = subprocess.run([sys.executable, "-c", start, *(word for name in only for word in ("--only", name)), "faults.py", "1/1", *command], cwd=folder, capture_output=True, text=True)
        assert (home / "code.txt").read_bytes() == b"one two\r\n"
        return done


STOPPED = '''import pathlib, sys
runs = pathlib.Path("runs.txt")
runs.write_text((runs.read_text() if runs.exists() else "") + "x")
names = ["keeps one", "keeps two"][:: 1 if len(runs.read_text()) % 2 else -1]
if "one" in pathlib.Path("code.txt").read_text():
    sys.exit(print(*(f"(pass) {name}" for name in names), sep="\\n"))
print(*(f"(fail) {name}" for name in (names[:1] if any("--bail" in word for word in sys.argv) else names)), sep="\\n")
sys.exit(1)
'''

TESTED = (sys.executable, "tests.py")
AS_TESTS = "(pass) keeps one [0.31ms]\n(pass) keeps two [0.31ms]\n(pass) flaky [0.31ms]\n"


class Faults(unittest.TestCase):
    def test_names_each_failed_test(self):
        done = plant({"both": ("code.txt", "one two", "three")}, *TESTED)
        self.assertEqual((done.returncode, done.stdout), (0, f"{AS_TESTS}caught  both\n        keeps one\n        keeps two\n        flaky (does not count, red in one of two runs)\n1 of 1 found\n"))

    def test_a_flaky_test_finds_nothing(self):
        done = plant({"unseen": ("code.txt", "\r\n", "\r\n\r\n")}, *TESTED)
        self.assertEqual((done.returncode, done.stdout.removeprefix(AS_TESTS).splitlines()[:2]), (1, ["MISSED  unseen", "        flaky (does not count, red in one of two runs)"]))

    def test_a_command_that_stops_at_the_first_red_test_still_finds_the_fault(self):
        for stop in (["--bail"], ["--bail=1"], ["--bail", "1"]):
            done = plant({"both": ("code.txt", "one", "x")}, sys.executable, "-c", STOPPED, *stop)
            self.assertEqual((done.returncode, done.stdout.splitlines()[2:]), (0, ["caught  both", "        keeps two", "        keeps one", "1 of 1 found"]), stop)

    def test_a_command_in_a_shell_stops_at_no_red_test_either(self):
        for stop in ("--bail", "--bail=1", "--bail 1"):
            done = plant({"both": ("code.txt", "one", "x")}, f"cat code.txt > seen.txt && {shlex.join([sys.executable, '-c', STOPPED])} {stop} 2> errors.txt")
            self.assertEqual((done.returncode, done.stdout.splitlines()[2:]), (0, ["caught  both", "        keeps two", "        keeps one", "1 of 1 found"]), stop)

    def test_a_skipped_test_is_skipped_and_never_missed(self):
        show = 'echo "(skip) keeps windows [0.10ms]"'
        done = plant({"elsewhere": ("code.txt", "one", "x")}, show)
        self.assertEqual((done.returncode, done.stdout.splitlines()[1:]), (1, ["SKIPPED elsewhere", "        keeps windows", "0 of 0 found, 1 skipped on this system"]))
        done = plant({"elsewhere": ("code.txt", "one", "x", "skip"), "here": ("code.txt", "one", "x", "one")}, "sh", "-c", f'[ "$1" = one ] || exec {show}; grep -q "$1" code.txt', "sh")
        self.assertEqual((done.returncode, done.stdout.splitlines()[-1]), (0, "1 of 1 found, 1 skipped on this system"), done.stdout)
        done = plant({"unseen": ("code.txt", "one", "x")}, f'{show}; echo "(pass) keeps two"')
        self.assertEqual((done.returncode, done.stdout.splitlines()[2:]), (1, ["MISSED  unseen", "        skipped on this system: keeps windows", "0 of 1 found"]))

    def test_an_old_text_of_several_lines_fits_a_file_with_windows_line_ends(self):
        done = plant({"end": ("code.txt", "two\n", "three\nfour\n")}, "! grep -q three code.txt || { od -c code.txt; exit 1; }")
        self.assertEqual((done.returncode, done.stdout.splitlines()[-1]), (0, "1 of 1 found"), done.stderr)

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
        done = plant({"seen": ("code.txt", "one", "x"), "unseen": ("code.txt", "two", "x")}, "grep", "-q", "one", "code.txt")
        self.assertEqual((done.returncode, done.stdout), (1, "caught  seen\n        grep -q one code.txt\nMISSED  unseen\n1 of 2 found\n"))

    def test_names_every_old_text_that_does_not_fit_and_runs_nothing(self):
        done = plant({"seen": ("code.txt", "one", "x"), "gone": ("code.txt", "three", "x"), "twice": ("code.txt", "o", "x"), "no file": ("none.txt", "one", "x"), "same": ("code.txt", "one", "one")}, "echo", "ran")
        self.assertEqual((done.returncode, done.stdout), (2, ""))
        self.assertEqual(done.stderr.splitlines(), ["4 of 5 faults do not fit, nothing ran:", "  gone: code.txt has the old text 0 times: 'three'", "  twice: code.txt has the old text 2 times: 'o'", "  no file: none.txt does not exist", "  same: the old and the new text for code.txt are the same: 'one'"])

    def test_runs_the_named_fault_alone_although_another_does_not_fit(self):
        faults = {"seen": ("code.txt", "one", "x"), "unseen": ("code.txt", "two", "x"), "gone": ("code.txt", "three", "x")}
        done = plant(faults, "grep", "-q", "one", "code.txt", only=["seen"])
        self.assertEqual((done.returncode, done.stdout.splitlines()[-1]), (0, "1 of 1 found"))
        done = plant(faults, "true", only=["sene"])
        self.assertEqual((done.returncode, done.stderr), (2, "faults.py has no fault 'sene'. It has:\n  seen\n  unseen\n  gone\n"))

    def test_plants_several_changes_as_one_fault(self):
        done = plant({"both": [("code.txt", "one", "three", 'three "two"'), ("code.txt", "two", "four"), ("code.txt", "three four", "gone")], "one": ("code.txt", "one", "three", "two")}, "sh", "-c", 'for each; do grep -q "$each" code.txt && exit 0; done; exit 1', "sh")
        self.assertEqual((done.returncode, [line for line in done.stdout.splitlines() if not line.startswith(" ")]), (1, ["caught  both", "MISSED  one", "1 of 2 found"]))

    def test_reads_a_list_and_never_runs_it(self):
        with tempfile.TemporaryDirectory() as folder:
            path = pathlib.Path(folder, "list.py")
            path.write_text("""'a list'
A, B = 'a.ts', 'b.ts'
t = lambda name: f'x.test.ts -t "{name}"'
def u(name): return 'u.test.ts -t "%s"' % name
MORE = {'third': (B, 'o', 'n'.replace('n', 'm'), '-t', 'two words')}
F = {'first': (A, 'o' + 'p', 'n', t('keeps one')), **MORE}
F['second'] = [(A, 'o', 'n', u('keeps two')), (B, 'o', 'n')]
F |= {'fourth': (A, 'o', 'n', *('-t', 'x')), 'fifth': ['a.ts', 'o', 'n', '-t', 'x']}
""")
            self.assertEqual([tuple(fault) for fault in planted.read(path)], [
                ("first", [("a.ts", "op", "n")], ("x.test.ts", "-t", "keeps one")),
                ("third", [("b.ts", "o", "m")], ("-t", "two words")),
                ("second", [("a.ts", "o", "n"), ("b.ts", "o", "n")], ("u.test.ts", "-t", "keeps two")),
                ("fourth", [("a.ts", "o", "n")], ("-t", "x")),
                ("fifth", [["a.ts", "o", "n"]], ("-t", "x")),
            ])
            path.write_text("F = 'a.ts'\nFAULTS = [('first', F, 'o', 'n', '-t \"keeps one\" a.test.ts')]")
            self.assertEqual([tuple(fault) for fault in planted.read(path)], [("first", [("a.ts", "o", "n")], ("-t", "keeps one", "a.test.ts"))])
            path.write_text("F = {'up': ('a/../../b.ts', 'o', 'n'), 'root': ('/b.ts', 'o', 'n'), 'in': ('./a.ts', 'o', 'n')}")
            with self.assertRaisesRegex(planted.Unfit, "no files of the checkout: a/../../b.ts, /b.ts$"):
                planted.read(path)
            ran = pathlib.Path(folder, "ran")
            for code in (f"import pathlib\npathlib.Path({str(ran)!r}).touch()", f"open({str(ran)!r}, 'w')", f"X = open({str(ran)!r}, 'w')", f"X = [open({str(ran)!r}, 'w') for _ in 'x']", f"def t(): open({str(ran)!r}, 'w')\nX = t()"):
                path.write_text(f"{code}\nF = {{'first': ('a.ts', 'o', 'n')}}\n")
                with self.assertRaisesRegex(planted.Unfit, "line [12] is code, and a list of faults is data"):
                    planted.read(path)
            self.assertFalse(ran.exists())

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
            (home / "given.py").write_text("F = {'seen it': ('code.txt', 'one', 'x'), 'unseen': ('code.txt', 'two', 'x')}")
            code = {"code.txt": b"one two\n"}
            runs, files = suite.planned(argparse.Namespace(suite="faults", faults=home / "given.py", run=["grep -q one code.txt"], parts=4, only=["seen it"]), "a" * 40, lambda _, file: code.get(file))
            for file, content in files.items():
                (home / "probe" / file).parent.mkdir(parents=True, exist_ok=True)
                (home / "probe" / file).write_text(content)
            (home / "code").mkdir()
            (home / "code/code.txt").write_bytes(code["code.txt"])
            done = subprocess.run(["sh", "-c", runs[0]], cwd=home / "code", capture_output=True, text=True)
            self.assertEqual((len(runs), done.returncode, done.stdout.splitlines()[-1:]), (1, 0, ["1 of 1 found"]), done.stderr)

    def test_the_whole_command_runs_for_each_fault(self):
        for run, words in (("cat code.txt > seen.txt && grep -q one seen.txt", ()), ("cat code.txt > seen.txt && grep -q", ("one seen.txt",)), ("cat code.txt | tee seen.txt | grep -q 'one t'", ())):
            with tempfile.TemporaryDirectory() as folder:
                home = pathlib.Path(folder)
                (home / "given.py").write_text(f"F = {{'seen': {('code.txt', 'one', 'x', *words)!r}, 'unseen': {('code.txt', chr(10), ' end', *words)!r}}}")
                runs, files = suite.planned(argparse.Namespace(suite="faults", faults=home / "given.py", run=[run], parts=1, only=[]), "a" * 40, lambda *_: b"one two\n")
                for file, content in files.items():
                    (home / "probe" / file).parent.mkdir(parents=True, exist_ok=True)
                    (home / "probe" / file).write_text(content)
                (home / "code").mkdir()
                (home / "code/code.txt").write_bytes(b"one two\n")
                done = subprocess.run([shutil.which("bash"), "-euo", "pipefail", "-c", runs[0]], cwd=home / "code", capture_output=True, text=True)
                self.assertEqual((done.returncode, [line for line in done.stdout.splitlines() if not line.startswith(" ")]), (1, ["caught  seen", "MISSED  unseen", "1 of 2 found"]), done.stderr)

    def test_an_old_text_that_does_not_fit_the_commit_stops_before_the_push(self):
        with tempfile.TemporaryDirectory() as folder:
            given = pathlib.Path(folder, "given.py")
            given.write_text("F = {'seen': ('code.txt', 'one', 'x'), 'gone': ('code.txt', 'three', 'x'), 'no file': ('none.txt', 'one', 'x')}")
            with self.assertRaises(suite.Refused) as refused:
                suite.planned(argparse.Namespace(suite="faults", faults=given, run=["true"], parts=1, only=[]), "a" * 40, lambda _, file: {"code.txt": b"one"}.get(file))
            self.assertEqual(str(refused.exception).splitlines()[1:], ["  gone: code.txt has the old text 0 times: 'three'", "  no file: none.txt does not exist"])

    @unittest.skipIf(os.name == "nt", "plant_copies.py runs on macOS and Linux")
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
            (home / "faults.py").write_text("F = {'seen': ('code.txt', 'one', 'x'), 'gone': ('code.txt', 'three', 'x')}")
            ask = lambda *given: subprocess.run([sys.executable, SUITES / "plant_copies.py", *given], env={"PATH": "/usr/bin:/bin", "HOME": folder}, capture_output=True, text=True)
            done = ask(repository, home / "faults.py")
            self.assertEqual((done.returncode, done.stdout, done.stderr), (2, "", "1 of 2 faults do not fit, nothing ran:\n  gone: code.txt has the old text 0 times: 'three'\n"))
            done = ask("--only", "seen", repository, home / "faults.py", sys.executable, "tests.py")
            self.assertEqual((done.returncode, done.stdout.splitlines()[-1]), (0, "1 of 1 found"), done.stderr)
            self.assertEqual(list((home / ".cache/plant-copies").iterdir()), [])


if __name__ == "__main__":
    unittest.main()
