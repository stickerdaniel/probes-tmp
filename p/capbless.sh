git apply ../probe/p/$1.patch || exit 1; git add -A
SOSIE_BLESS=1 cargo test --release --locked -p sosie-resolve --test review resolved_fixtures 2>&1 | tail -5
git diff --stat | tail -3; git diff --binary > /tmp/b.patch; cat ../probe/p/$1.patch > /tmp/a.patch; git add -A; git diff --cached --binary > ../probe/p/$1.patch; git reset -q --hard
python3 ../probe/p/captures.py $1
