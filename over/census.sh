set -uo pipefail
root=$PWD; [ "$RUNNER_OS" = Windows ] && root=$(cygpath -m "$PWD")
export CENSUS_FILE="$root/census.txt"; rm -f "$CENSUS_FILE"; red=0
{ echo "preload = [\"$root/census.cjs\"]"; cat bunfig.toml; } > "$RUNNER_TEMP/bunfig.toml" && cp "$RUNNER_TEMP/bunfig.toml" bunfig.toml
echo "preload = [\"$root/census.cjs\"]" > "${CENSUS_HOME:-$HOME}/.bunfig.toml"
for command in "$@"; do bash -c "$command" || { echo "CENSUS RED $command"; red=1; }; done
python3 - "$CENSUS_FILE" <<'P' || python - "$CENSUS_FILE"
import collections, re, sys
rows = [l.rstrip("\n").split("\t") for l in open(sys.argv[1], encoding="utf-8", errors="replace")]
rows = [r for r in rows if len(r) == 5]
def entry(name):
    name = name.replace("\\", "/")
    found = re.findall(r"[\w./@$-]*/([\w.@-]+/[\w.@-]+\.(?:c|m)?[jt]sx?)", name)
    program = re.split(r" ", name)[0].split("/")[-1]
    mode = re.search(r"(?:main|engine|ownmcp-engine)(?:\.ts|\.exe)? ((?:cli|probe) \S+|daemon|stdio|doctor|bridge-worker)", name)
    return " ".join([program if not found else found[0], mode.group(1) if mode else ""]).strip()
ends = {r[1]: r[0] for r in rows if r[0].startswith("exit")}
seen = collections.defaultdict(collections.Counter)
for r in rows:
    if r[0] == "start": seen[entry(r[4])][ends.get(r[1], "ended by a signal or without an event")] += 1
for name, counts in sorted(seen.items()): print("CENSUS", name, dict(counts))
for r in rows:
    if r[0] == "exit 13": print("CENSUS 13:", r[4][:260], "after", r[3], "ms")
print("CENSUS processes", sum(sum(c.values()) for c in seen.values()), "with 13:", sum(r[0] == "exit 13" for r in rows))
P
exit $red
