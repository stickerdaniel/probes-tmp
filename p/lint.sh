O=$PWD/../out; mkdir -p $O; git apply ../probe/p/$1.patch || exit 1
cargo fmt --all --check || echo FMT
cargo clippy --workspace --all-targets --locked -- -D warnings > $O/clippy.log 2>&1; grep -E "^(error|warning)" -A7 $O/clippy.log | head -120
shift; [ $# -gt 0 ] && { cargo test --release --locked -p sosie-core --no-fail-fast "$@" > $O/t.log 2>&1; grep -E "^error|FAILED|panicked|test result|left|right" $O/t.log | cut -c1-300 | head -60; tail -60 $O/t.log | cut -c1-400; }; true
