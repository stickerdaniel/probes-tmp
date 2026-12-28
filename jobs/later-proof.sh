set +e
T=apps/engine/src/journal-migration.test.ts
run() { bun test --timeout 120000 ./$T; echo "== $1: exit $?"; }
bun run typecheck; echo "== typecheck: exit $?"
bun run lint; echo "== lint: exit $?"
run "without a later migration"
python3 - <<'P'
p='packages/core/journal.ts'
s=open(p).read()
a='''      UNIQUE (session, after)
    )`;
  }),
};
'''
assert s.count(a)==1
s=s.replace(a,a[:-3]+'''  "12_later": Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`ALTER TABLE claim ADD COLUMN later TEXT NOT NULL DEFAULT 'none'`;
    yield* sql`CREATE TABLE later (id TEXT PRIMARY KEY)`;
  }),
};
''')
open(p,'w').write(s)
P
git diff --stat
run "new helper with migration 12"
cp $T /tmp/new-helper.ts
git show 73f5aeb2d37190a766706683a9e1a30c9304161f:$T > $T
run "old helper with migration 12"
cp /tmp/new-helper.ts $T; git checkout packages/core/journal.ts
python3 - <<'P'
p='apps/engine/src/journal-migration.test.ts'
s=open(p).read()
a='yield* old`INSERT OR REPLACE INTO ${old(name)} ${old.insert(row)}`;'
assert s.count(a)==1
open(p,'w').write(s.replace(a,'yield* Effect.succeed(row);'))
P
run "fault: no row copied"
cp /tmp/new-helper.ts $T
python3 - <<'P'
p='apps/engine/src/journal-migration.test.ts'
s=open(p).read()
a='=> name === "10_open_calls")'
assert s.count(a)==1
open(p,'w').write(s.replace('all.slice(0, all.findIndex(([name]) => name === "10_open_calls"))','all'))
P
run "fault: no migration left to run"
exit 0
