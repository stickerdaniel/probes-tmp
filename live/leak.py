p="apps/engine/test/fixture/live-reads.ts"; s=open(p).read()
a="(value.length > 7 ? text.includes(value) : value.length > 2 && standsIn(text, value))"; assert s.count(a)==1
s=s.replace(a,"value.length > 2 && text.includes(value)")
a="      leaked: [...leakedIn(output), ...leakedIn(log)],"; assert s.count(a)==1
s=s.replace(a,"      leaked: ([...leakedIn(output), ...leakedIn(log)].forEach((where) => console.error(`LEAK ${JSON.stringify(where)}`)), console.error(`IDS ${(log.match(/[0-9a-z]*c-1[0-9a-z]*/gu) ?? []).length} log lines ${log.split('\\n').length}`), [...leakedIn(output), ...leakedIn(log)]),")
open(p,"w").write(s)
