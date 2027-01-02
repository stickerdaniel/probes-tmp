OFFERED = 'apps/engine/src/offered.ts'
FRONT = 'packages/front/server.ts'
F = {
    'one number for every recipe': (OFFERED, 'generation: generationOf(recipe), subject', 'generation: 0, subject'),
    'only the addresses of now': (FRONT, 'method === "resources/read" ?', 'method === "resources/none" ?'),
    'every address for good': (FRONT, '              readable.delete(name);\n', ''),
    'views of a recipe that is off': (FRONT, 'view === undefined || isWithdrawn(view) ?', 'view === undefined ?'),
}
