import subprocess,sys,re
root=sys.argv[1]
T_G='apps/engine/src/grant-actions.test.ts'; T_E='apps/engine/src/account-without-recipe.test.ts'; T_J='packages/core/journal.test.ts'
J='packages/core/journal.ts'; P='apps/engine/src/policy.ts'; F='apps/engine/src/platform.ts'; D='apps/engine/src/dispatch.ts'; A='apps/engine/src/actions.ts'
Q="WHERE account = ${account} AND scope = ${scope} AND effect = 'write' AND tool IS NOT NULL ORDER BY tool"
faults=[
('journal ignores the scope',J,Q,Q.replace(" AND scope = ${scope}",""),T_J),
('journal ignores the account',J,Q,Q.replace("account = ${account} AND ",""),T_J),
('journal takes reads too',J,Q,Q.replace(" AND effect = 'write'",""),T_J),
('journal takes unnamed tools',J,Q,Q.replace(" AND tool IS NOT NULL",""),T_J),
('journal repeats a tool',J,"SELECT DISTINCT tool","SELECT tool",T_J),
('no second look with the old names',P,'if (written.length === 0) return','if (written.length >= 0) return',T_E),
('old names looked up first',P,'read(yield* fencedOverKnown(caller)), "GrantDenied"','Effect.andThen(writtenBy(caller), read(yield* fencedOverKnown(caller))), "GrantDenied"',T_G),
('real adapter hides the locked journal',F,'''        Effect.mapError(() => outcomeUnknown),
      ),
    );
};

const fencesOf''','''        Effect.mapError(() => outcomeUnknown),
      ),
    ).pipe(Effect.orElseSucceed((): ReadonlyArray<Written> => []));
};

const fencesOf''',T_E),
('offered tools in front of the written ones',P,'(held) => withWritten(held, written)','(held) => ({ ...held, tools: [...held.tools, ...withWritten(held, written).tools] })',T_G),
('written tool goes to every site',P,"idOf(resource) === account ? [{ name","account !== undefined ? [{ name",T_G),
('written tool is a read',P,'name: tool, effect: "write"','name: tool, effect: "read"',T_G),
('a reader asks the journal too',P,'''.filter((account) => !("grant" in current) || managesAccount(current.grant, current.accounts, account))''','',T_G),
('locked journal answers GrantDenied',P,'(scopeOf(principal.success), accounts);','(scopeOf(principal.success), accounts).pipe(Effect.orElseSucceed(() => []));',T_G),
('a caller without write access asks the journal',P,'accounts.length === 0 ? [] : yield*','yield*',T_G),
('written tools of the owner for all',F,'journal.writtenTools(account, scope)','journal.writtenTools(account, "local-user/local")',T_E),
('platform keeps the written tools out',F,'''        Context.add(WrittenTools, writtenIn(device, resume)),
''','',T_E),
('no RecipeRemoved',D,'return removed ? recipeRemoved : grantDenied;','return removed ? grantDenied : grantDenied;',T_E),
('RecipeRemoved to a caller that cannot see it',D,'row.account === account && knows(current, row.account)','row.account === account',T_E),
('RecipeRemoved in deletion',D,'state !== "deleting" && state !== "erased" && ','state !== "erased" && ',T_E),
('RecipeRemoved after deletion',D,'state !== "deleting" && state !== "erased" && ','state !== "deleting" && ',T_E),
('RecipeRemoved with the recipe there',D,'Option.isNone(installed.integrationOf(integration))','integration !== ""','apps/engine/src/account-disconnect.test.ts'),
]
part,parts=map(int,sys.argv[2].split('/'))
faults=faults[part::parts]
missed=0
for test in sorted({f[4] for f in faults}):
    r=subprocess.run(['bun','test','--timeout','60000',test],cwd=root,capture_output=True,text=True,errors='replace')
    if r.returncode: print('BROKEN without a fault: '+test+' '+(r.stdout+r.stderr)[-800:]); sys.exit(1)
for name,file,old,new,test in faults:
    p=f'{root}/{file}'; s=open(p).read()
    n=s.count(old)
    if n!=1: print(f'BROKEN {name}: {n} places'); missed+=1; continue
    open(p,'w').write(s.replace(old,new))
    try:
        r=subprocess.run(['bun','test','--timeout','60000',test],cwd=root,capture_output=True,text=True,errors='replace')
        out=r.stdout+r.stderr
        failed=re.findall(r'^\(fail\) (.*)$',out,re.M)
        print(('CAUGHT ' if r.returncode else 'MISSED ')+name+' | '+(' ; '.join(f[:110] for f in failed) or out[-300:].replace('\n',' ')),flush=True)
        missed+=r.returncode==0
    finally: open(p,'w').write(s)
print('missed',missed)
