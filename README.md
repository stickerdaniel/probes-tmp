# Front of the sign-in window on Windows

These are the raw data and scripts of two measurements of [ownmcp/ownmcp#413](https://github.com/ownmcp/ownmcp/issues/413). The installed OwnMCP app gives its engine the right to put a window in front, and the engine raises a covered Chrome window.

| Folder | Run | Scripts from | Product code | Cases |
| --- | --- | --- | --- | --- |
| `run6` | [51567629051](https://github.com/stickerdaniel/probes-tmp/actions/runs/51567629051) | `ed06288` | the patch in `scripts/candidate.patch`, equal to `479af56a` | mouse, 2 s, 10 s and 60 s, own and earlier engine |
| `run7` | [51592889391](https://github.com/stickerdaniel/probes-tmp/actions/runs/51592889391) | `9dbc1ad` | `13497c8c` | mouse, Enter, Space, touch and pen, 2 s, with a third process |

- `front-*/*.json` holds one entry per round. `inFront` says whether `GetForegroundWindow` belonged to the Chrome of the account at the end of the round.
- `front-any-1` in `run7` gives the right to every process on purpose. The third process then reaches the front.
- `workflow.yml` started the run from a branch with the scripts in `probe/`.

Run the tables from this folder:

```sh
for file in run6/*/*.json; do python3 run6/table.py "$file"; done
python3 run7/table.py
```

## The real buttons of the sign-in dialog

These runs drive the installed app of `ownmcp/ownmcp` at `116a18fc` and cover [ownmcp/ownmcp#619](https://github.com/ownmcp/ownmcp/issues/619). The old package is that commit. The fixed package adds `wait-for-the-pipe.patch`. The third package adds `two-instances.patch` and keeps the old `dial`.

| Folder | Run | Scripts from | Cases |
| --- | --- | --- | --- |
| `run8` | [51654483200](https://github.com/stickerdaniel/probes-tmp/actions/runs/51654483200) | `648315b` | old package, first series |
| `run9` | [51659126168](https://github.com/stickerdaniel/probes-tmp/actions/runs/51659126168), cancelled | `6095842` | old package with a log of each pipe call |
| `run10` | [51659828968](https://github.com/stickerdaniel/probes-tmp/actions/runs/51659828968), cancelled | `260dbfe` | one trial round |
| `run11` | [51660980206](https://github.com/stickerdaniel/probes-tmp/actions/runs/51660980206) | `a627a44` | old package, tests of the fix in `fix.log` |
| `run12` | [51663608247](https://github.com/stickerdaniel/probes-tmp/actions/runs/51663608247) | `a5dd57c` | all three packages, planted faults in `faults.log` |
| `run13` | [51666524620](https://github.com/stickerdaniel/probes-tmp/actions/runs/51666524620) | `db4e464` | fixed package, 20 clicks on "Connect", each in a freshly started app, no third process |

- `clicks` counts the clicks that reached the button. `starts` counts the sign-ins that the app sent.
- `ipc` lists each call of the page to the app with its times and its answer.
- Rounds named `any` give the right to every process on purpose.
- `run13/front-first-2/first-2-10.json` is the one round without a sign-in window. The app closed the silent connection after 10.0 s, and the next call found no free pipe instance for 2.0 s.
- The job in `run11/fix.log` ended red in the step with the planted faults, because its script searched for the wrong line ends. `run12/faults.log` holds the repeated step.

```sh
python3 table.py run12
python3 rounds.py run13
```

## The right before `user32.dll` is loaded, and the engine that stands still

| Folder | Run | Scripts from | Product code | Cases |
| --- | --- | --- | --- | --- |
| `run14` | [51669065638](https://github.com/stickerdaniel/probes-tmp/actions/runs/51669065638) | `6ec908f` | `116a18fc` with `wait-for-the-pipe.patch` | the right without the app (`front-right`), a third process that asks once (`once-*`), a held engine (`after-*`), 411 first starts (`front-starts-*`) |
| `run15` | [51675047962](https://github.com/stickerdaniel/probes-tmp/actions/runs/51675047962) | `61372af` | the same | 290 first starts on two machines, one machine with a loaded disk (`front-starts-3`), a separate process that writes 4 KB to `C:` and `D:` (`disk-*.jsonl`) |

- `engine-*.jsonl` lists the calls of the engine with their duration, and the lag of its event loop.
- `stalls.jsonl` lists each time the event loop stood still, seen from a second process.
- The dumps in both runs stopped the engine while they were written. The stalls of 8.9 s in `run14`, and of 14.2 s and 4.1 s on the first two machines of `run15`, are longer because of that.
- 24 rounds of `run14` have no result. Windows gave a process number a second time, and the script then missed the engine.

```sh
python3 once.py
python3 starts.py
python3 disk.py
```
