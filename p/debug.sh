O=$PWD/../out; mkdir -p $O; git apply ../probe/p/$1.patch || exit 1; l=$1; shift
cargo fmt --all --check || echo FMT
cargo clippy --workspace --all-targets --locked -- -D warnings > $O/clippy.log 2>&1; grep -E "^(error|warning)" -A7 $O/clippy.log | head -60
time cargo test --locked -p sosie-core --no-fail-fast "$@" > $O/debug-$l.log 2>&1
grep -E "^error|FAILED|panicked|overflow|test result" $O/debug-$l.log | cut -c1-260
