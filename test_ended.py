import contextlib
import io
import json
import subprocess
import unittest
from unittest import mock

import ended


def ref(*runs):
    return {"target": {"checkSuites": {"nodes": [{"status": status, "conclusion": conclusion, "workflowRun": {"url": "u"}, "checkRuns": {"nodes": [{"name": name, "status": "COMPLETED" if end else "IN_PROGRESS", "conclusion": end} for name, end in jobs]}} for status, conclusion, jobs in runs]}}}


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

    def waits(self, *answers):
        """Return the exit code and the seconds between the questions. An answer is a branch and the queries left, or the text of a refusal."""
        given, slept = iter(answers), []

        def gh(command, **_):
            self.assertIn("rateLimit { remaining }", command[-1])
            answer = next(given)
            text = answer if isinstance(answer, str) else json.dumps({"data": {"repository": {"r0": answer[0]}, "rateLimit": {"remaining": answer[1]}}})
            return subprocess.CompletedProcess(command, 0, text, "")

        with mock.patch("subprocess.run", gh), mock.patch("time.sleep", slept.append), mock.patch("sys.argv", ["ended.py", "a"]), contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as end:
            ended.main()
        return end.exception.code, slept

    def test_it_asks_less_often_while_the_account_has_few_queries_left(self):
        runs, green = ref(("IN_PROGRESS", None, [("a", None)])), ref(("COMPLETED", "SUCCESS", [("a", "SUCCESS")]))
        spent = '{"errors":[{"type":"RATE_LIMIT","code":"graphql_rate_limit"}]}'
        self.assertEqual(self.waits((runs, 1000), (runs, 999), (runs, 4990), (green, 4989)), (0, [60, 300, 60]))
        self.assertEqual(self.waits(spent, (runs, 4990), "", (green, 4989)), (0, [300, 60, 60]))

    def test_a_branch_without_a_run_is_given_up_after_five_minutes(self):
        self.assertEqual(self.waits(*[(ref(), 4000)] * 5), (2, [60] * 4))
        self.assertEqual(self.waits(*[(ref(), 10)] * 2), (2, [300]))

    def test_the_name_of_a_suite_stands_for_its_branch(self):
        self.assertEqual([ended.whole("a-b"), ended.whole("check/a")], ["probe/ownmcp-suite-a-b", "check/a"])


if __name__ == "__main__":
    unittest.main()
