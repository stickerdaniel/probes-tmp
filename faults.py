p='packages/browser/page/pause.ts'
g='packages/browser/page/gate.ts'
F = {
 'the pause is switched off': (p, 'yield* browser("Fetch.enable", { patterns: everyDocument });', ''),
 'a wrapped Chrome gets a pause of its own': (p, 'const pauseOf = ({ connection }: Generation) => {', 'const pauseOf = (connection: Generation) => {'),
 'the end of a visit switches the pause off': (p, 'if (judges.size > 0 || scope === undefined) return Effect.void;', 'if (scope === undefined) return Effect.void;'),
 'the gate names no address': (g, 'if (!opens(url)) asked.add(url);', ''),
}
