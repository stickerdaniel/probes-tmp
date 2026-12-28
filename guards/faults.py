K='release/registry/workflows/check.yml'
P='release/registry/workflows/publish.yml'
F={
 'an older run signs': (P,'if [ "$newest" != "$GITHUB_SHA" ]; then','if false; then','release/registry/workflows.test.ts'),
 'the newest run is refused': (P,'if [ "$newest" != "$GITHUB_SHA" ]; then','if true; then','release/registry/workflows.test.ts'),
 'an older pin passes': (K,'              ahead | identical) ;;\n','              ahead | behind | identical) ;;\n','release/registry/workflows.test.ts'),
 'the same pin is refused': (K,'              ahead | identical) ;;\n','              ahead) ;;\n','release/registry/workflows.test.ts'),
 'the release has another step': ('release/registry/workflows/publish.yml','              ahead | identical) ;;\n','              ahead) ;;\n','release/registry/workflows.test.ts'),
 'the issue has no owner': ('scripts/registry-state.ts',', assignee: owner','','scripts/registry-state.test.ts'),
 'the assignee is dropped': ('scripts/github.ts','...(assignee === undefined ? {} : { assignees: [assignee] })','','scripts/registry-state.test.ts'),
 'a red check closes the issue': ('scripts/registry-state.ts','result === "success"','result !== "none"','scripts/registry-state.test.ts'),
 'a green check keeps the issue': ('scripts/registry-state.ts','result === "success" ? undefined : ','','scripts/registry-state.test.ts'),
 'no result counts as red': ('scripts/registry-state.ts','!result || ','','scripts/registry-state.test.ts'),
 'an unreadable pin passes': (K,'names no readable commit of the tools."\n              exit 1','names no readable commit of the tools."\n              exit 0','release/registry/workflows.test.ts'),
 'an unreadable pin passes in silence': (K,'if [[ ! $before =~ ^[0-9a-f]{40}$ ]]; then','if false; then','release/registry/workflows.test.ts'),
 'the first release is refused': (K,'if [ -n "$held" ]; then','if true; then','release/registry/workflows.test.ts'),
}
