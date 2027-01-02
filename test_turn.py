import datetime
import json
import os
import pathlib
import signal
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from unittest import mock

import turn

GH = """#!{python}
import json, pathlib, sys
words = " ".join(sys.argv)
folder = pathlib.Path({folder!r})
with open(folder / "asked", "a") as file:
    file.write("x")
if (folder / "down").exists():
    sys.exit("gh: HTTP 502")
suites = json.loads((folder / "suites.json").read_text())
branch = sys.argv[-1].removeprefix("branch=refs/heads/")
data = {{"repository": {{"ref": {{"target": {{"checkSuites": {{"nodes": suites.get(branch, [])}}}}}} if branch in suites else None}}}}
known = [suite for nodes in suites.values() for suite in nodes if suite["workflowRun"]]
for part in words.split(" repository(")[0].split("resource(url: ")[1:]:
    url = part.split('"')[1]
    data[f"r{{len(data) - 1}}"] = next(({{"checkSuite": suite}} for suite in known if suite["workflowRun"]["url"] == url), None)
print(json.dumps({{"data": data}}))
"""
APP = {"status": "QUEUED", "conclusion": None, "createdAt": "2026-12-31T21:16:11Z", "workflowRun": None}


def suite(number, status="IN_PROGRESS", conclusion=None, ago=0):
    created = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(seconds=ago)
    return {"status": status, "conclusion": conclusion, "createdAt": created.strftime("%Y-%m-%dT%H:%M:%SZ"), "workflowRun": {"url": f"https://github.com/{turn.HOME}/actions/runs/{number}"}}


class Turn(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = pathlib.Path(folder.name)
        gh = self.folder / "bin/gh"
        gh.parent.mkdir()
        gh.write_text(GH.format(python=sys.executable, folder=folder.name))
        gh.chmod(0o755)
        self.github({})
        self.path = f"{gh.parent}:{os.environ['PATH']}"
        for patch in (mock.patch.dict(os.environ, PATH=self.path), mock.patch.multiple(turn, FOLDER=self.folder / "state", POLL=0.02, ASK=0)):
            patch.start()
            self.addCleanup(patch.stop)

    def github(self, suites):
        fresh = self.folder / "suites.new"
        fresh.write_text(json.dumps({branch: [APP, *nodes] for branch, nodes in suites.items()}))
        fresh.replace(self.folder / "suites.json")

    def enter(self, *branches, **given):
        for branch in branches:
            turn.enter(branch, "a" * 40, f"lane {branch}", **given)

    def stand(self, branch):
        got = threading.Event()

        def wait():
            try:
                turn.take(branch)
                got.set()
            except turn.Refused:
                pass

        waiter = threading.Thread(target=wait)
        waiter.start()
        self.addCleanup(waiter.join)
        self.addCleanup(self.clear)
        self.until(lambda: self.stands(branch) or self.states()[branch] == "running")
        return got

    def stands(self, branch):
        with turn.locked():
            return turn.ready({"branch": branch})

    def clear(self):
        with turn.locked():
            turn.save([])

    def until(self, true):
        end = time.monotonic() + 20
        while not true():
            self.assertLess(time.monotonic(), end)
            time.sleep(0.005)

    def states(self):
        return {row["branch"]: row["state"] for row in turn.load()}

    def later(self, seconds):
        moved = time.time() + seconds
        patch = mock.patch.object(turn.time, "time", lambda: moved)
        patch.start()
        self.addCleanup(patch.stop)

    def test_two_takers_at_once_get_one_turn(self):
        self.enter("one", "two")
        both, save, answers = threading.Barrier(2), turn.save, {}

        def slow(rows):
            try:
                both.wait(0.5)
            except threading.BrokenBarrierError:
                pass
            save(rows)

        with mock.patch.object(turn, "save", slow):
            takers = [threading.Thread(target=lambda branch=branch: answers.update({branch: turn.take(branch, now=True)})) for branch in ("one", "two")]
            for taker in takers:
                taker.start()
            for taker in takers:
                taker.join()
        self.assertEqual(len([reason for reason in answers.values() if reason is None]), 1, answers)
        self.assertEqual(sorted(self.states().values()), ["running", "waiting"])

    def test_two_commands_at_once_get_one_turn(self):
        self.enter("one", "two")
        command = [sys.executable, turn.__file__, "take", "--now"]
        takers = [subprocess.Popen([*command, branch], env={**os.environ, "SUITE_TURN": str(turn.FOLDER)}, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True) for branch in ("one", "two")]
        said = [taker.communicate() for taker in takers]
        self.assertEqual(sorted(taker.returncode for taker in takers), [0, 1], said)

    def test_the_oldest_ready_row_is_next(self):
        self.enter("runs", "sleeps", "first", "second")
        turn.take("runs")
        second = self.stand("second")
        first = self.stand("first")
        turn.back("runs")
        self.until(first.is_set)
        self.assertFalse(second.is_set())
        self.assertEqual(self.states(), {"runs": "done", "sleeps": "waiting", "first": "running", "second": "waiting"})
        sleeps = self.stand("sleeps")
        turn.back("first")
        self.until(sleeps.is_set)
        self.assertFalse(second.is_set())
        turn.back("sleeps")
        self.until(second.is_set)

    def test_a_killed_take_is_passed_over(self):
        self.enter("runs", "killed", "next")
        turn.take("runs")
        taker = subprocess.Popen([sys.executable, turn.__file__, "take", "killed"], start_new_session=True, env={**os.environ, "SUITE_TURN": str(turn.FOLDER)})
        self.until(lambda: self.stands("killed"))
        os.killpg(taker.pid, signal.SIGKILL)
        taker.wait()
        turn.back("runs")
        self.assertIsNone(turn.take("next", now=True))
        self.assertEqual(self.states(), {"runs": "done", "killed": "waiting", "next": "running"})

    def test_a_row_for_the_release_goes_first(self):
        self.enter("runs", "old")
        self.enter("release", release=True)
        turn.take("runs")
        old, release = self.stand("old"), self.stand("release")
        turn.back("runs")
        self.until(release.is_set)
        self.assertFalse(old.is_set())
        turn.back("release")
        self.until(old.is_set)

    def test_an_ended_run_frees_the_turn(self):
        self.enter("runs", "next")
        self.github({"runs": [suite(1, "COMPLETED", "FAILURE", ago=7200)]})
        turn.take("runs")
        self.assertIsNotNone(turn.take("next", now=True))
        self.github({"runs": [suite(2), suite(3, "COMPLETED", "SUCCESS")]})
        self.assertIsNotNone(turn.take("next", now=True))
        self.github({"runs": [suite(2, "COMPLETED", "FAILURE"), suite(3, "COMPLETED", "SUCCESS")]})
        self.assertIsNone(turn.take("next", now=True))
        self.assertEqual(turn.load()[0]["result"], "failure, success")

    def test_a_cancelled_run_keeps_the_turn_while_it_moves(self):
        self.enter("a")
        turn.take("a")
        stopped, again = [suite(1, "COMPLETED", "CANCELLED")], [suite(1, "QUEUED")]

        def moved(_):
            self.github({"a": again})
            return False

        for moves, state in ((lambda _: True, "running"), (moved, "running"), (lambda _: False, "done")):
            self.github({"a": stopped})
            with mock.patch.object(turn.slots, "moves", moves):
                turn.settle(force=True)
            self.assertEqual(turn.load()[0]["state"], state)

    def test_a_run_outlives_its_branch(self):
        self.enter("runs", "next")
        turn.take("runs")
        self.github({"runs": [suite(2)]})
        turn.settle()
        for moved in ({"other": [suite(2)]}, {"other": [suite(2)], "runs": [suite(3, "COMPLETED", "SUCCESS")]}):
            self.github(moved)
            self.assertIsNotNone(turn.take("next", now=True))
        self.github({"other": [suite(2, "COMPLETED", "CANCELLED"), suite(3, "COMPLETED", "SUCCESS")]})
        self.assertIsNone(turn.take("next", now=True))

    def test_a_turn_without_a_run_goes_back_to_its_place(self):
        self.enter("idle", "next")
        turn.take("idle")
        self.later(turn.START + 5)
        (self.folder / "down").touch()
        self.assertIsNotNone(turn.take("next", now=True))
        (self.folder / "down").unlink()
        self.assertIsNone(turn.take("next", now=True))
        self.assertEqual([(row["branch"], row["state"]) for row in turn.load()], [("idle", "waiting"), ("next", "running")])

    def test_back_refuses_while_the_run_goes_on(self):
        self.enter("runs")
        turn.take("runs")
        self.github({"runs": [suite(2)]})
        with self.assertRaises(turn.Refused):
            turn.back("runs")
        self.assertEqual(self.states(), {"runs": "running"})

    def test_a_second_enter_keeps_the_place(self):
        self.enter("one", "two")
        self.assertEqual(turn.enter("one", "b" * 40, "lane one"), 1)
        self.assertEqual([(row["branch"], row["head"][0]) for row in turn.load()], [("one", "b"), ("two", "a")])

    def test_a_branch_takes_its_turn_again_after_a_lost_answer(self):
        self.enter("one", "two")
        turn.take("one")
        self.assertIsNone(turn.take("one", now=True))
        self.assertIsNotNone(turn.take("two", now=True))

    def test_many_takers_ask_github_once_a_minute(self):
        self.enter("runs", "one", "two")
        turn.take("runs")
        with mock.patch.object(turn, "ASK", 60):
            for branch in ("one", "two") * 5:
                turn.take(branch, now=True)
        self.assertEqual((self.folder / "asked").read_text(), "x")

    def test_show_names_the_run_and_the_line(self):
        self.enter("runs", "sleeps", "stands")
        turn.take("runs")
        self.github({"runs": [suite(2)]})
        self.stand("stands")
        lines = turn.show().splitlines()
        self.assertEqual([line.split()[0] for line in lines], ["running", "waiting", "waiting"])
        self.assertIn("/actions/runs/2", lines[0])
        self.assertIn("passed over", lines[1])
        self.assertIn("ready", lines[2])


if __name__ == "__main__":
    unittest.main()
