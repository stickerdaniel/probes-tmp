import contextlib
import io
import unittest
from unittest import mock

import ended


def job(name, end):
    if end == "waits":
        return {"name": name, "status": "PENDING", "conclusion": None}
    return {"name": name, "status": "COMPLETED" if end else "IN_PROGRESS", "conclusion": end}


def ref(*runs):
    return {"target": {"oid": "0f5e", "checkSuites": {"nodes": [{"status": status, "conclusion": conclusion, "workflowRun": {"url": "u", "file": {"path": "a.yml"}}, "checkRuns": {"nodes": [job(*one) for one in jobs]}} for status, conclusion, jobs in runs]}}}


class Ended(unittest.TestCase):
    def test_the_state_of_a_branch(self):
        for expected, given in (
            ("missing", None),
            ("none", ref()),
            ("green", ref(("COMPLETED", "SUCCESS", [("a", "SUCCESS"), ("b", "SKIPPED")]))),
            ("open", ref(("IN_PROGRESS", None, [("a", "SUCCESS"), ("b", None)]))),
            ("open", ref(("COMPLETED", "SUCCESS", [("a", "SUCCESS")]), ("QUEUED", None, []))),
            ("open and red", ref(("IN_PROGRESS", None, [("a", "FAILURE"), ("b", None)]))),
            ("red", ref(("COMPLETED", "FAILURE", [("a", "FAILURE")]))),
            ("red", ref(("COMPLETED", "CANCELLED", []))),
            ("open and red", ref(("IN_PROGRESS", None, [("a", "TIMED_OUT"), ("b", None)]))),
            ("red", ref(("COMPLETED", "SUCCESS", [("a", "SUCCESS")]), ("COMPLETED", "FAILURE", [("b", "TIMED_OUT")]))),
        ):
            with self.subTest(expected):
                self.assertEqual(ended.judge(given)[0], expected)

    def test_a_red_or_open_job_is_named(self):
        self.assertEqual(ended.judge(ref(("IN_PROGRESS", None, [("a", "FAILURE"), ("b", None), ("c", "SUCCESS")])))[1], ["  FAILURE a", "  IN_PROGRESS b", "  IN_PROGRESS u"])

    def test_it_ends_once_every_run_has_ended(self):
        for states, tries, red, code in (
            (["green", "green"], 0, False, 0),
            (["green", "red"], 0, False, 1),
            (["green", "open"], 0, False, None),
            (["red", "open"], 0, False, None),
            (["open and red"], 0, False, None),
            (["open and red"], 0, True, 1),
            (["red", "open"], 0, True, 1),
            (["open"], 0, True, None),
            (["green", "none"], 4, False, None),
            (["green", "none"], 5, False, 2),
            (["open", "missing"], 0, False, 2),
        ):
            with self.subTest(states=states, tries=tries, red=red):
                self.assertEqual(ended.ends(states, tries, red), code)

    def watch(self, *answers, repo=ended.HOME, flags=(), moves=(), finish=()):
        """Give one answer a minute. Return the exit code, the looks and the runs that were moved."""
        moves, finish = iter(moves), iter(finish)
        looks, moved = iter(answers), []
        count = [0]

        def ask(*_):
            count[0] += 1
            return [next(looks)]

        with mock.patch.object(ended, "ask", ask), mock.patch.object(ended.slots, "move", lambda *run: moved.append(run)), mock.patch.object(ended.slots, "moves", lambda _: next(moves, False)), mock.patch.object(ended.slots, "finish", lambda *_: next(finish, None)), mock.patch.object(ended.time, "sleep"), mock.patch("sys.argv", ["ended.py", "a", "--repo", repo, *flags]), contextlib.redirect_stdout(io.StringIO()), self.assertRaises(SystemExit) as stop:
            ended.main()
        return stop.exception.code, count[0], moved

    def test_a_run_that_waits_as_a_whole_at_two_looks_moves(self):
        green, waits = ref(("COMPLETED", "SUCCESS", [("a", "SUCCESS")])), ref(("PENDING", None, [("a", "waits"), ("b", "waits")]))
        part = ref(("PENDING", None, [("a", None), ("b", "waits")]))
        self.assertEqual(self.watch(waits, waits, green), (0, 3, [("probe/ownmcp-suite-a", "u", "0f5e", "a.yml")]))
        self.assertEqual(self.watch(waits, part, waits, green), (0, 4, []))
        self.assertEqual(self.watch(waits, waits, green, repo="o/r"), (0, 3, []))

    def test_a_cancelled_run_is_red_at_the_second_look(self):
        stopped, waits = ref(("COMPLETED", "CANCELLED", [("a", "CANCELLED")])), ref(("QUEUED", None, [("a", None)]))
        green, red = ref(("COMPLETED", "SUCCESS", [("a", "SUCCESS")])), ref(("COMPLETED", "FAILURE", [("a", "FAILURE")]))
        self.assertEqual(self.watch(stopped, stopped), (1, 2, []))
        self.assertEqual(self.watch(stopped, waits, green), (0, 3, []))
        self.assertEqual(self.watch(red), (1, 1, []))

    def test_a_cancelled_run_is_open_while_it_moves(self):
        stopped, green = ref(("COMPLETED", "CANCELLED", [("a", "CANCELLED")])), ref(("COMPLETED", "SUCCESS", [("a", "SUCCESS")]))
        self.assertEqual(self.watch(stopped, stopped, stopped, green, moves=[True, True]), (0, 4, []))
        self.assertEqual(self.watch(stopped, stopped, stopped, moves=[True, False]), (1, 3, []))
        self.assertEqual(self.watch(stopped, stopped, green, finish=["started again"]), (0, 3, []))
        self.assertEqual(self.watch(stopped, stopped, repo="o/r", moves=[True]), (1, 2, []))

    def test_red_waits_for_a_run_that_is_cancelled_in_part(self):
        part, green = ref(("PENDING", None, [("a", "CANCELLED"), ("b", "waits")])), ref(("COMPLETED", "SUCCESS", [("a", "SUCCESS")]))
        self.assertEqual(self.watch(part, green, flags=["--red"]), (0, 2, []))
        self.assertEqual(self.watch(part, part, green, flags=["--red"], moves=[True]), (0, 3, []))
        self.assertEqual(self.watch(part, part, flags=["--red"]), (1, 2, []))
        self.assertEqual(self.watch(ref(("IN_PROGRESS", None, [("a", "FAILURE"), ("b", None)])), flags=["--red"]), (1, 1, []))

    def test_the_name_of_a_suite_stands_for_its_branch(self):
        self.assertEqual([ended.whole("a-b"), ended.whole("check/a")], ["probe/ownmcp-suite-a-b", "check/a"])


if __name__ == "__main__":
    unittest.main()
