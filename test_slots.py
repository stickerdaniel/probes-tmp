import json
import unittest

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

    def test_own_job_concurrency_is_refused(self):
        with self.assertRaises(slots.Unreadable):
            slots.stamp(FILE.replace("    runs-on: ubuntu-latest\n", "    concurrency: mine\n    runs-on: ubuntu-latest\n"), "a.yml", "probe/x")


if __name__ == "__main__":
    unittest.main()
