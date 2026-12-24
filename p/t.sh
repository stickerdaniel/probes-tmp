set -u
O=$PWD/../out; mkdir -p $O; P=$PWD/../probe/p; l=$1; shift
git apply $P/$l.patch || exit 1
cargo test --release --locked -p sosie-core --no-fail-fast "$@" -- --nocapture > $O/$l.log 2>&1
grep -E "^error|^  -->|FAILED|panicked|gate .* limit|strong pixels|pixels off|paint:|above the limit" $O/$l.log | sort | uniq -c | sort -rn | cut -c1-230 | head -80
cp -r target/parity $O/ 2>/dev/null; true
