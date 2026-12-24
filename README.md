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
