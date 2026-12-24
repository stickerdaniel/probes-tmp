p='e2e/ipc.ts'; s=open(p).read()
a='return typeof integration === "string" && offering !== undefined ? { integration, ...offering } : undefined;'
assert s.count(a)==1
open(p,'w').write(s.replace(a,'return typeof integration !== "string" ? undefined : offering !== undefined ? { integration, ...offering } : { refused: unknownIntegration(integration) };'))
