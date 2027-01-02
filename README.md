# probes-tmp

Temporary repository for short CI measurements on GitHub-hosted runners.
It holds probe scripts and their result files. It is deleted when the measurements are done.

## Slots

At most `JOBS` jobs run here at once, at most `MACOS` of them on macOS. Both numbers stand at the top of [`slots.py`](slots.py).
Every job needs a slot. This command writes the slots into all files in `.github/workflows` of your branch, on macOS and Linux:

```sh
curl -fsSL https://raw.githubusercontent.com/stickerdaniel/probes-tmp/main/slots.py | python3 - --write
```

- Without `--write` it prints the empty slots and changes no file.
- It asks GitHub through `gh` which slots are empty and gives each job the shortest queue. Run it right before the push. Without an answer it spreads the jobs by branch and file name.
- Run it after you add or rename a job, and again when `JOBS` or `MACOS` changed.
- A slot is a job-level `concurrency` group with `queue: max`. Waiting jobs run in the order they came. GitHub cancels a job that finds 100 others waiting for its slot.
- A job has room for one group. Put `cancel-in-progress` at the top level of the file.
- Branches named `check/…` get the slots in `CHECK_JOBS` for themselves.
- [`guard.yml`](.github/workflows/guard.yml) cancels a run that has a job without a slot. The reason stands in the log of the newest [guard run](https://github.com/stickerdaniel/probes-tmp/actions/workflows/guard.yml).
- A step with `if: always()` can hold its runner for up to 5 minutes after the guard cancelled the run.
- The command leaves out `guard.yml`, the guard has a place of its own.
- After a change to `slots.py`, run `python3 test_slots.py`.

## Runs that fill gaps

A run that nobody waits for starts when enough slots are empty. [`fill.py`](fill.py) waits for that and exits 0.

```sh
python3 fill.py 6 && git push origin HEAD:refs/heads/probe/my-run
```

- The number counts the Linux jobs that run at once. `--macos 1` adds a job on macOS.
- The run moves up with its age: after 30 minutes half of the slots are enough, after 60 minutes it starts. `--within` sets another number of minutes.
- After a change, run `python3 test_fill.py`.

## Turns for whole suites

One whole suite runs here at a time. [`turn.py`](turn.py) holds the line in `~/.local/state/suite-turn` on the machine the suites are started from.

```sh
python3 turn.py enter probe/my-suite <commit> my-lane
python3 turn.py take probe/my-suite && git push origin HEAD:refs/heads/probe/my-suite
python3 turn.py back probe/my-suite
python3 turn.py show
```

- A row is `waiting`, `running` or `done`. `take` waits for the turn and exits 0 with it.
- A row whose `take` is not running is passed over and keeps its place. Rows entered with `--release` go first.
- A row is done once its run on GitHub has ended. `back` is for a turn or a place that nobody needs any more.
- After a change, run `python3 test_turn.py`.

## Suites and checks

One command runs a desktop suite or checks of `ownmcp/ownmcp` at a pushed branch or commit. It writes the workflow with its slots, pushes `probe/ownmcp-suite-<name>` and prints the run.

```sh
python3 suite.py my-change member/my-change interface cases/assistants.ts
python3 suite.py my-change member/my-change e2e deletion.e2e.ts --project webkit --system linux macos
python3 suite.py my-change member/my-change e2e --parts 4
python3 suite.py my-change member/my-change test apps/engine/src/faces.test.ts --system linux windows macos
python3 suite.py my-change member/my-change checks --run 'bun run typecheck' --run 'bun --bun eslint .'
python3 suite.py my-change member/my-change faults --faults faults.py --run 'bun test scripts/changelog.test.ts' --parts 4
python3 suite.py my-change member/my-change faults --faults faults.py --run 'bun test scripts/changelog.test.ts' --only 'ends a day early'
python3 suite.py my-change member/my-change faults --faults faults.py --run 'bun generate.ts > list.txt && bun test scripts/list.test.ts' --system windows macos
python3 suite.py my-change --status
python3 suite.py my-change --results
python3 suite.py my-change --remove
```

- The suites are `e2e`, `interface`, `browser`, `executor` and `fixture`. Without files the whole suite runs. `test` runs the named files of `bun test` and installs no Chrome and no xvfb. `python3 suite.py --help` lists the options.
- The workflow [`suites/desktop.yml`](suites/desktop.yml) has the system packages, the browsers and the native packages.
- `browser` with named files takes the options of `bun test` from `e2e:browser` in the `package.json` of the commit.
- A planted fault is found by a test that was green without it and is red in two runs with it. The report names each failed test. `--bail` is left out of the command, because both runs could stop at another test. A run that hangs, or ends with an error before any test, finds nothing. The rule stands in [`suites/verdict.py`](suites/verdict.py).
- The list of faults has the form of `plant-faults`, see [`suites/planted.py`](suites/planted.py). It is data: the scripts read it and never run it, and a list with other code is refused with its line.
- `--run` takes one line for bash. The line runs as a whole for each fault, with `&&`, pipes and redirects, and the words of a fault go to its end.
- `checks` and `faults` run on Linux, or on each system that `--system` names.
- A fault counts as `SKIPPED` when the system skips every test that its command names. A job in which all faults are skipped is red.
- `suite.py` refuses an option that the suite does not use, and a commit that is not on GitHub.
- `faults` compares every old text with the commit before it pushes. It names all that do not fit, and nothing runs.
- `python3 suites/plant_copies.py [--only <name>] <repository> <faults.py>` plants faults under the same rule on your own machine, 6 copies side by side.
- `--results` reads the log of each finished job. It prints how many tests passed, were skipped and failed, each red test, each fault that nothing found, and up to 10 slow tests. [`results.py`](results.py) says when a test counts as slow.
- After a change, run `python3 test_suite.py`, `python3 test_faults.py` and `python3 test_results.py`.

## Checks that never start

A push one second after `gh pr create` can get no checks. This command waits until every workflow that belongs to a push has a run for the head of the pull request. It names those without a run, says what to do and exits 1.

```sh
python3 started.py 1066
```

- It takes several numbers. `--within` sets the seconds to wait, 90 by default.
- It reads the workflows on `main` of `ownmcp/ownmcp`. A workflow with `paths` is left out.
- After a change, run `python3 test_started.py`.

## Wait for runs

```sh
python3 ended.py recorder-jobs check/ownmcp-desktop
```

- The command waits until every run on these branches has ended. A name without `/` is the name of a `suite.py` run.
- It asks GitHub once a minute with one GraphQL query for all branches. That uses none of the 100 REST reads per hour. A run that waits as a whole costs at least one REST read a minute for the list of held slots, and a cancelled run one or two for its variable.
- It ends with 0 when all are green and with 1 when one is red. `--red` ends at the first red job, `--once` prints the state at once.
- A run keeps the slots of its push. When your own thread pushed it, all its jobs wait for their slots at two looks in a row, and there is an empty slot of the same kind for each of them, this command cancels the run and starts it again in those slots. A run with a started job stays as it is, and so does the run of another thread: `slots.py --write` notes the thread in `~/.local/state/slots`.
- The run keeps its number and its commit, and its attempt goes up by one. GitHub shows it as cancelled for about ten seconds, so `ended.py` and `turn.py` call a cancelled run ended only when they see it a second time and no move is under way. `gh run watch` ends there.
- The new slots stand in the repository variable `MOVED_<run>` until the run has started again. A run whose branch moved on or is gone stays cancelled.
- One process on a machine moves a run at a time. It holds `~/.local/state/slots.lock`, and its end frees it. When it was killed after the cancel, the next `ended.py` of the same thread starts the run again. Others wait ten minutes for that before they call the run red.
- After a change, run `python3 test_ended.py`.

### What the guard saw

This command counts the runs with slots, without slots and cancelled, by branch prefix, and lists the red passes of the guard with their reason. It needs a signed-in `gh`. The time is UTC, the second number is the hours to count. Without both it counts the last hour.

```sh
curl -fsSL https://raw.githubusercontent.com/stickerdaniel/probes-tmp/main/guard_log.py | python3 - 2026-12-24T21 1
```
