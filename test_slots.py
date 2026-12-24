import contextlib
import http.client
import io
import json
import os
import pathlib
import re
import tempfile
import unittest
import urllib.error
from unittest import mock

import slots

FILE = """name: probe
on: push
jobs:
  one:
    runs-on: ubuntu-latest
    steps:
      - run: |
          jobs:
            fake: 1
  many:
    strategy:
      matrix:
        os: [ubuntu-latest, macos-latest]
    runs-on: ${{ matrix.os }}
    steps:
      - run: sleep 1
"""
CALLER = "jobs:\n  call:\n    uses: ./.github/workflows/called.yml\n"


def found(files, branch="probe/x"):
    return slots.problems("a.yml", branch, files.__getitem__)


def run_guard(runs, answer, only=""):
    """Run the guard against a fake GitHub. `answer(url)` returns a file, raises, or returns None for an accepted request."""
    posted = []

    def urlopen(request, timeout):
        url = request if isinstance(request, str) else request.full_url
        if not isinstance(request, str) and request.get_method() == "POST":
            posted.append("/".join(url.split("/")[-2:]))
        body = answer(url)
        if body is None:
            body = json.dumps({"workflow_runs": runs if "status=in_progress" in url else []})
        return io.BytesIO(body.encode())

    environment = {"GITHUB_REPOSITORY": "o/r", "GH_TOKEN": "x", "GITHUB_RUN_ID": "1"}
    output = io.StringIO()
    with mock.patch.object(slots.urllib.request, "urlopen", urlopen), mock.patch.object(slots.time, "sleep"), mock.patch.dict(os.environ, environment), contextlib.redirect_stdout(output):
        code = slots.guard(only)
    return code, posted, output.getvalue()


def run(number, branch="probe/x"):
    return {"id": number, "event": "push", "status": "in_progress", "path": f"{number}.yml", "head_branch": branch, "head_sha": "abc", "html_url": f"https://run/{number}"}


class Guard(unittest.TestCase):
    def files(self, url):
        return FILE if url.endswith(".yml") else None

    def test_guard_starts_for_new_runs_and_reruns(self):
        text = (pathlib.Path(__file__).parent / ".github/workflows/guard.yml").read_text()
        types = re.search(r"types: \[(.*)\]", text)[1].split(", ")
        self.assertLessEqual({"requested", "in_progress"}, set(types))

    def test_cancel_also_ends_jobs_that_always_run(self):
        code, posted, _ = run_guard([run(7)], self.files)
        self.assertEqual((code, posted), (0, ["7/cancel", "7/force-cancel"]))

    def test_run_that_already_ended_is_no_failure(self):
        def answer(url):
            if url.endswith("cancel"):
                raise urllib.error.HTTPError(url, 409, "Conflict", {}, None)
            return self.files(url)

        code, _, output = run_guard([run(7)], answer)
        self.assertEqual((code, "Cancelled" in output), (0, False))

    def test_other_branches_are_only_reported(self):
        code, posted, output = run_guard([run(7)], self.files, only="probe/slots-")
        self.assertEqual((code, posted), (0, []))
        self.assertIn("would cancel probe/x", output)

    def test_short_read_error_is_repeated(self):
        errors = {part: [http.client.IncompleteRead(b""), urllib.error.URLError("reset")] for part in (".yml", "status=in_progress")}

        def answer(url):
            for part, waiting in errors.items():
                if part in url and waiting:
                    raise waiting.pop()
            return self.files(url)

        code, posted, _ = run_guard([run(7)], answer)
        self.assertEqual((code, len(posted)), (0, 2))

    def test_unreadable_run_does_not_hide_the_next_one(self):
        def answer(url):
            if "/7.yml" in url:
                raise http.client.IncompleteRead(b"")
            return self.files(url)

        code, posted, _ = run_guard([run(7), run(8)], answer)
        self.assertEqual((code, posted), (1, ["8/cancel", "8/force-cancel"]))

    def test_second_source_answers_while_the_first_is_down(self):
        def answer(url):
            if "raw.githubusercontent.com" in url:
                raise urllib.error.URLError("Backend.max_conn reached")
            return FILE if "/contents/7.yml" in url else None

        code, posted, _ = run_guard([run(7)], answer)
        self.assertEqual((code, posted), (0, ["7/cancel", "7/force-cancel"]))

    def test_run_missing_in_the_status_lists_is_found(self):
        def answer(url):
            if "/actions/runs?" in url:
                listed = [] if "status=" in url else [run(7), {**run(8), "status": "completed"}]
                return json.dumps({"workflow_runs": listed})
            return self.files(url)

        code, posted, _ = run_guard([], answer)
        self.assertEqual((code, posted), (0, ["7/cancel", "7/force-cancel"]))

    def test_unreadable_list_does_not_hide_the_other_runs(self):
        def answer(url):
            if "status=queued" in url:
                raise http.client.IncompleteRead(b"")
            return self.files(url)

        code, posted, _ = run_guard([run(8)], answer)
        self.assertEqual((code, posted), (1, ["8/cancel", "8/force-cancel"]))


class Slots(unittest.TestCase):
    def test_stamp_gives_every_job_a_slot_once(self):
        self.assertEqual(len(found({"a.yml": FILE})), 2)
        stamped = slots.stamp(FILE, "a.yml", "probe/x")
        self.assertEqual(found({"a.yml": stamped}), [])
        self.assertEqual(slots.stamp(stamped, "a.yml", "probe/x"), stamped)

    def test_json_workflow_gets_slots(self):
        text = json.dumps({"on": "push", "jobs": {"one": {"runs-on": "macos-latest", "steps": []}}})
        stamped = slots.stamp(text, "a.yml", "probe/x")
        self.assertRegex(json.loads(stamped)["jobs"]["one"]["concurrency"]["group"], r"^slot-macos-\d+$")
        self.assertEqual(found({"a.yml": stamped}), [])

    def test_check_slots_belong_to_check_branches(self):
        stamped = slots.stamp(FILE, "a.yml", "check/x")
        self.assertIn("slot-check-linux-", stamped)
        self.assertEqual(found({"a.yml": stamped}, "check/x"), [])
        self.assertEqual(len(found({"a.yml": stamped}, "probe/x")), 2)

    def test_slot_above_the_limit_is_reported(self):
        stamped = slots.stamp(FILE, "a.yml", "probe/x")
        low, high = f"slot-linux-{slots.COUNT['linux']}", f"slot-linux-{slots.COUNT['linux'] + 1}"
        moved = "\n".join(f"      group: {high}" if line.startswith("      group: slot-linux-") else line for line in stamped.split("\n"))
        self.assertIn("above the limit", found({"a.yml": moved})[0])
        self.assertEqual(found({"a.yml": moved.replace(high, low)}), [])

    def test_macos_job_in_a_linux_slot_is_reported(self):
        stamped = slots.stamp(FILE, "a.yml", "probe/x").replace("runs-on: ubuntu-latest", "runs-on: macos-latest")
        self.assertEqual(len(found({"a.yml": stamped})), 1)

    def test_waiting_jobs_must_not_replace_each_other(self):
        stamped = slots.stamp(FILE, "a.yml", "probe/x").replace("queue: max", "queue: single")
        self.assertEqual(len(found({"a.yml": stamped})), 2)

    def test_called_file_is_checked(self):
        files = {"a.yml": CALLER, ".github/workflows/called.yml": FILE}
        self.assertEqual(len(found(files)), 2)
        files[".github/workflows/called.yml"] = slots.stamp(FILE, "called.yml", "probe/x")
        self.assertEqual(found(files), [])
        self.assertEqual(len(found({"a.yml": CALLER.replace("./", "other/repo/") + "\n"})), 1)

    def test_unknown_notation_is_reported(self):
        self.assertIn("cannot be read", found({"a.yml": "on: push\njobs: {one: {runs-on: ubuntu-latest}}\n"})[0])

    def test_alias_as_runs_on_is_refused(self):
        for alias in ("*system", "[self-hosted, *system]"):
            text = FILE.replace("runs-on: ubuntu-latest", f"runs-on: {alias}")
            with self.assertRaises(slots.Unreadable):
                slots.stamp(text, "a.yml", "probe/x")

    def test_guard_file_keeps_its_own_group(self):
        with tempfile.TemporaryDirectory() as folder, contextlib.redirect_stdout(io.StringIO()), contextlib.chdir(folder), mock.patch("sys.argv", ["slots.py", "--branch", "probe/x"]):
            workflows = pathlib.Path(".github/workflows")
            workflows.mkdir(parents=True)
            for name in ("guard.yml", "probe.yml"):
                (workflows / name).write_text(FILE)
            self.assertEqual(slots.main(), 0)
            self.assertEqual((workflows / "guard.yml").read_text(), FILE)
            self.assertIn("slot-linux-", (workflows / "probe.yml").read_text())

    def test_own_job_concurrency_is_refused(self):
        with self.assertRaises(slots.Unreadable):
            slots.stamp(FILE.replace("    runs-on: ubuntu-latest\n", "    concurrency: mine\n    runs-on: ubuntu-latest\n"), "a.yml", "probe/x")


if __name__ == "__main__":
    unittest.main()
