# Time of each step in `sosie preview`

`time-marks.patch` applies to `stickerdaniel/sosie` at `3413ddf`. The patched program writes the start and end of each step to the file in `SOSIE_TIMES`.

```bash
git checkout 3413ddf && git apply time-marks.patch
cargo build --release --locked -p sosie-cli
python3 table.py target/release/sosie 20 runs.json
python3 variants.py runs.json
```

- `table.py` sends 4 live GitHub requests per preview with the token of `gh`. 20 runs and 1 warm-up are 84 requests.
- `variants.py` reads `runs.json` and prints the time that five ways to fetch the avatar would save.
