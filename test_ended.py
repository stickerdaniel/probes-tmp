import unittest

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

    def test_the_name_of_a_suite_stands_for_its_branch(self):
        self.assertEqual([ended.whole("a-b"), ended.whole("check/a")], ["probe/ownmcp-suite-a-b", "check/a"])


if __name__ == "__main__":
    unittest.main()
