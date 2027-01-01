import unittest
from unittest import mock

import fill
import slots


class Clock:
    def __init__(self):
        self.now = 0

    def monotonic(self):
        return self.now

    def sleep(self, seconds):
        assert seconds > 0
        self.now += seconds


class Fill(unittest.TestCase):
    def minutes(self, jobs, empty, within=60):
        """Return after how many minutes the run starts. `empty(minute)` gives the numbers of empty slots or raises."""
        clock = Clock()

        def empty_slots():
            return {kind: list(range(count)) for kind, count in {"linux": 0, "macos": 0, **empty(clock.now / 60)}.items()}

        with mock.patch.object(fill, "time", clock), mock.patch.object(slots, "empty_slots", empty_slots):
            return fill.wait(jobs, within * 60) / 60

    def test_a_run_starts_at_once_with_a_slot_for_every_job(self):
        self.assertEqual(self.minutes({"linux": 6, "macos": 1}, lambda _: {"linux": 6, "macos": 1}), 0)

    def test_a_run_waits_for_the_system_it_needs(self):
        self.assertEqual(self.minutes({"linux": 1, "macos": 1}, lambda minute: {"linux": 9, "macos": int(minute >= 10)}), 10)
        self.assertEqual(self.minutes({"linux": 6, "macos": 0}, lambda _: {"linux": 6}), 0)

    def test_an_older_run_needs_fewer_empty_slots(self):
        self.assertEqual([self.minutes({"linux": 6}, lambda _, free=free: {"linux": free}) for free in (5, 3, 1, 0)], [10, 30, 50, 60])

    def test_more_jobs_than_slots_need_all_slots(self):
        self.assertEqual(self.minutes({"linux": 40}, lambda _: {"linux": slots.COUNT["linux"]}), 0)

    def test_a_run_without_an_answer_of_github_starts_in_time(self):
        def refused(minute):
            raise OSError("no answer")

        with mock.patch("sys.stderr"):
            self.assertEqual(self.minutes({"linux": 6}, refused, within=5), 5)


if __name__ == "__main__":
    unittest.main()
