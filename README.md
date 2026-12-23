# Time of each step in `sosie preview`

The patched program writes the start and end of each step to the file in `SOSIE_TIMES`.

| Patch | Applies to `stickerdaniel/sosie` |
| --- | --- |
| `time-marks.patch` | `3413ddf`, before the early avatar connection |
| `time-marks-early.patch` | `main` with stickerdaniel/sosie#409 |

```bash
git apply time-marks-early.patch
cargo build --release --locked -p sosie-cli
python3 table.py target/release/sosie 9 runs.json
```

- `table.py` sends 4 live GitHub requests per preview with the token of `gh`. 9 runs and 1 warm-up are 40 requests.
- `variants.py` reads a `runs.json` of the first patch and prints the time that five ways to fetch the avatar would save.
