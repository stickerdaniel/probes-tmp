import contextlib
import io
import unittest

import started

FLOWS = [
    "name: ci\non:\n  pull_request:\n  push:\n    branches: [main]\npermissions: {}\n",
    "name: changelog\non:\n  pull_request_target:\n    branches: [main]\n    types: [opened, synchronize]\n",
    "name: registry\non:\n  pull_request:\n    paths:\n      - release/**\n  schedule:\n    - cron: '1 1 * * *'\n",
    "name: welcome\non:\n  pull_request_target:\n    types: [opened]\n",
    "name: publish\non:\n  workflow_dispatch:\njobs:\n  pull_request:\n    runs-on: x\n",
]
BOTH = (("ci", "pull_request", None), ("changelog", "pull_request_target", "SUCCESS"))


def pull(*runs, **given):
    suites = [{"conclusion": conclusion, "workflowRun": {"event": event, "workflow": {"name": name}}} for name, event, conclusion in runs]
    return {"number": 7, "state": "OPEN", "mergeable": "MERGEABLE", "baseRefName": "main", "headRefName": "member/a", "headRefOid": "a" * 40, "commits": {"nodes": [{"commit": {"oid": "a" * 40, "checkSuites": {"nodes": [*suites, {"conclusion": None, "workflowRun": None}]}}}]}} | given


def ran(*answers, within=60):
    left, waits, out = list(answers), [], io.StringIO()
    with contextlib.redirect_stdout(out):
        code = started.main([7], within, lambda _: (FLOWS, [left.pop(0) if len(left) > 1 else left[0]]), waits.append)
    return code, out.getvalue().strip(), len(waits)


class Started(unittest.TestCase):
    def test_waits_until_each_workflow_has_a_run(self):
        self.assertEqual(ran(pull(), pull(BOTH[0]), pull(*BOTH)), (0, "#7 aaaaaaaaa: every check started", 2))

    def test_names_what_did_not_start_and_says_what_to_do(self):
        for runs, names in (((), "ci, changelog"), ((BOTH[0],), "changelog"), ((BOTH[0], ("changelog", "pull_request_target", "CANCELLED")), "changelog")):
            code, text, _ = ran(pull(*runs), within=0)
            self.assertEqual((code, text), (1, f"#7 aaaaaaaaa: NOT STARTED: {names}. Close and reopen it: gh pr close 7 -R ownmcp/ownmcp && gh pr reopen 7 -R ownmcp/ownmcp"))

    def test_gives_no_advice_to_reopen_a_release_or_a_conflict(self):
        for given, advice in (({"mergeable": "CONFLICTING"}, "Rebase it."), ({"headRefName": "release/next"}, "this is the release.")):
            code, text, _ = ran(pull(**given), within=0)
            self.assertEqual((code, text.endswith(advice), "gh pr" in text), (1, True, False))

    def test_expects_only_what_starts_for_this_base_and_state(self):
        self.assertEqual(ran(pull(BOTH[0], baseRefName="member/b"), within=0)[0], 0)
        self.assertEqual(ran(pull(state="MERGED"), within=0)[:2], (0, "#7 aaaaaaaaa: merged"))


if __name__ == "__main__":
    unittest.main()
