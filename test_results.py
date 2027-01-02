import unittest

import results

TIME = "2027-01-01T21:58:47.1234567Z "
START = f"{'a' * 40}: bun test --timeout"


def read(*lines, failed=False):
    return results.read("\ufeff" + "\r\n".join(TIME + line for line in lines), failed)


class Results(unittest.TestCase):
    def test_counts_each_test_once_and_names_the_red_ones(self):
        rows = read(f"{START} 300000 ./a.test.ts", r"##[group]packages\browser\a.test.ts:", "(pass) the window > opens [735.70ms]", "\x1b[31m(fail)\x1b[0m the window > closes [734.79ms]", "(skip) the window > hides", "1 tests failed:", "(fail) the window > closes [734.79ms]", "(skip) the window > hides", " 1 pass", failed=True)
        self.assertEqual(rows, ["1 pass, 1 skip, 1 fail", "red: the window > closes  (packages/browser/a.test.ts)"])

    def test_reads_playwright_and_cargo(self):
        rows = read("  \u2713   1 [webkit] \u203a e2e/a.e2e.ts:3:1 \u203a a page \u203a opens (3.5s)", "  \u2718   2 [chromium] \u203a e2e/a.e2e.ts:3:1 \u203a a page \u203a opens (3.1s)", "  -   3 [webkit] \u203a e2e/a.e2e.ts:9:1 \u203a a page \u203a closes", "test shell::opens ... ok", "test shell::closes ... FAILED", failed=True)
        self.assertEqual(rows, ["2 pass, 1 skip, 2 fail", "red: a page \u203a opens  (e2e/a.e2e.ts)", "red: shell::closes  (cargo)"])

    def test_names_a_test_that_takes_far_longer_than_its_siblings(self):
        rows = read(f"{START} 300000 ./a.test.ts", "a.test.ts:", *(f"(pass) a page > case {index} [{took}ms]" for index, took in enumerate((4000, 4100, 3900, 18000))), *(f"(pass) a unit > case {index} [{took}ms]" for index, took in enumerate((1, 1, 1, 900))))
        self.assertEqual(rows, ["8 pass, 0 skip, 0 fail", "slow: 18.0 s, its siblings 4.0 s  a page > case 3"])

    def test_names_a_test_near_its_limit(self):
        tests = [f"(pass) case {index} [3.{index}s]" for index in range(4)]
        self.assertEqual(read(f"{'a' * 40}: bun test a.test.ts", *tests), ["4 pass, 0 skip, 0 fail", *(f"near its limit of 5 s: 3.{index} s  case {index}" for index in (3, 2, 1, 0))])
        self.assertEqual(read(f"{'a' * 40}: bun run test a.test.ts", "$ bun test --timeout 60000 a.test.ts", *tests), ["4 pass, 0 skip, 0 fail"])
        self.assertEqual(read(f"{'a' * 40}: git apply a.patch && bun run test a.test.ts", "$ bun scripts/test.ts a.test.ts", *tests), ["4 pass, 0 skip, 0 fail"])

    def test_shows_each_fault_that_nothing_found_with_its_reason(self):
        rows = read("caught  first", "        keeps one", "MISSED  second", "        skipped on this system: keeps two", "HANGS   third", "SKIPPED fourth", "        keeps four", "1 of 3 found, 1 skipped on this system", failed=True)
        self.assertEqual(rows, ["MISSED second", "  skipped on this system: keeps two", "HANGS third", "SKIPPED fourth", "  keeps four", "1 of 3 found, 1 skipped on this system"])

    def test_shows_the_end_of_a_red_job_without_a_red_test(self):
        self.assertEqual(read("error: no such file", "##[error]Process completed with exit code 1.", "Post job cleanup.", failed=True), ["the end of the output:", "  error: no such file", "  ##[error]Process completed with exit code 1."])
        self.assertEqual(read("bash: bum: command not found", "Without a fault, this fails: bum test", "##[error]exit code 1", failed=True), ["Without a fault, this fails: bum test", "the end of the output:", "  bash: bum: command not found", "  Without a fault, this fails: bum test", "  ##[error]exit code 1"])


if __name__ == "__main__":
    unittest.main()
