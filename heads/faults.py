A = 'packages/browser/authoring/'
C = './packages/browser/test/picture.ts -t '
one = lambda name: C + f'"screen of 1 {name}"'
two = lambda name: C + f'"screen of 2 {name}"'
text = lambda name: one(f'masks the text {name}$')
drawn = lambda name: one(f'masks the field or picture {name}$')
kept = lambda name: one(f'leaves {name} as it is$')
refused = lambda name: one(f'is missing for {name},')
PLAIN, SCROLLED, PINCH = one('shows the control'), one('covers the credential on a scrolled page'), one('covers the credential after a pinch')
UNIT = './packages/browser/authoring/areas.test.ts -t '
masked = lambda names: one(f'masks the text ({names})$')
ordinary = lambda name: one(f'masks no word of {name},')
listed = lambda name: one(f'is missing while the list {name} is open')
F = {
  'the mask left out': (A + 'pixels.ts', 'for (const box of boxes) yield* covered(raster, view, box, pause);', '', PLAIN),
  'without the division': (A + 'view.ts', 'const unit = layoutViewport.clientWidth / (width * scale);', 'const unit = 1;', two('covers the credential on a scrolled page')),
  'without the visual viewport': [(A + 'drawn.ts', ' - view.left', '', PINCH), (A + 'drawn.ts', ' - view.top', '')],
  'moved by the scroll position': [(A + 'drawn.ts', '(x - scrollOffsetX)', 'x', SCROLLED), (A + 'drawn.ts', '(y - scrollOffsetY)', 'y')],
  'without the scale of the picture': [(A + 'pixels.ts', 'width / view.width, width', '1, width', two('shows the control')), (A + 'pixels.ts', 'height / view.height, height', '1, height')],
  'without the page zoom': (A + 'view.ts', '({ x: x * zoom, y: y * zoom, width: width * zoom, height: height * zoom,', '({ x: x * (zoom / zoom), y, width, height,', C + '"a page at .* covers the credential on the page scrolled"'),
  'without withMarks': (A + 'matching.ts', 'const copy = yield* page(read);', 'const copy = (yield* Effect.mapError(comparison.find(read), () => unavailable)).length > 0 ? "" : read;', text('newKey')),
  'neighbours compared alone only': (A + 'areas.ts', 'new Set([...(yield* inNeighbours(pieces.map(({ shown }) => shown))), ...(yield* inNeighbours(pieces.map(({ written }) => written)))])', 'new Set<number>()', masked('lines|spacedSpans|splitByLineBreak')),
  'a match by hidden fields': [(A + 'fields.ts', '"hidden", ', '', kept('hiddenField')), (A + 'areas.ts', 'return drawn.laid.flatMap((laid): ReadonlyArray<Piece>', 'return [...drawn.laid, ...drawn.names.flatMap((name, node): ReadonlyArray<Laid> => (name === "input" && !drawn.laid.some((laid) => laid.node === node) ? [{ node, box: { x: 0, y: 0, width: 5000, height: 5000 }, text: undefined, lines: [], style: () => "" }] : []))].flatMap((laid): ReadonlyArray<Piece>')],
  'the 2 pixels left out': (A + 'pixels.ts', 'const margin = 2;', 'const margin = 0;', PLAIN),
  'a password field known by its value only': (A + 'fields.ts', 'isPassword || isMeant ? Effect.succeed(true) :', 'labels.length >= 0 ? Effect.succeed(false) :', drawn('password')),
  'a password field known by its type only': [(A + 'fields.ts', 'isPassword: isDotted || words.some((word) => passwordWords.has(word))', 'isPassword: isDotted', drawn('newPassword')), (A + 'fields.ts', 'words.some((word) => secretWords.has(word))', 'false'), (A + 'fields.ts', 'labels: isButton ?', 'labels: value.length >= 0 ?')],
  'a password field known by its name only': (A + 'fields.ts', 'isPassword || isMeant ? Effect.succeed(true) :', '', drawn('password')),
  'a background picture taken for a colour': (A + 'pictures.ts', 'const sources = ["background-image", ', 'const sources = [', drawn('background')),
  'every full-size background exempt': (A + 'pictures.ts', '!isIcon(laid))', '!isIcon(laid) && laid.box.height < 400)', drawn('backgroundOverPage')),
  'an inline SVG without text left visible': (A + 'areas.ts', ' || isDrawing ||', ' ||', drawn('code')),
  'a list picture left visible': (A + 'areas.ts', 'if (!isPicturedListItem(laid)) continue;', 'continue;', drawn('marker')),
  'a copy by use left visible': (A + 'areas.ts', '(hasCopies || defined[node] === true)', 'defined[node] === true', refused('use')),
  'the value of a button left out': (A + 'fields.ts', 'const value = name === "select" ?', 'const value = name === "select" || buttons.has(type) ?', drawn('inputButton')),
  'a copy of an undrawn text left visible': (A + 'areas.ts', 'if (yield* holdsCopied(shown, isCopied, matching)) return', 'if (drawn.names.length < 0) return', refused('useOfHidden')),
  'a text drawn by a pattern left visible': (A + 'areas.ts', ', "pattern"]', ']', refused('patternOfText')),
  'a text drawn by a clip left visible': (A + 'areas.ts', '["clippath", ', '[', refused('clipOfText')),
  'a text drawn by a mask left visible': (A + 'areas.ts', '"mask", "pattern"]', '"pattern"]', refused('maskOfText')),
  'a text drawn by a marker left visible': (A + 'areas.ts', '"marker", "mask"', '"mask"', refused('markerOfText')),
  'a copy by a prefixed name left visible': (A + 'drawn.ts', '.replace(/^[^:]+:/u, "")', '', refused('useWithPrefix')),
  'a skipped text taken for a drawn one': (A + 'areas.ts', 'skippedAt === undefined || isVisible(skippedAt)', '(skippedAt?.length ?? 0) >= 0', kept('skippedText')),
  'a title between two halves of a copied text': (A + 'areas.ts', '"style", "title"]', '"style"]', refused('useOfTitled')),
  'each match beside a clip taken for a copy': (A + 'areas.ts', 'const copying = new Set(["feimage", ', 'const copying = new Set(["clippath", "feimage", ', kept('clippedChart')),
  'a shadow from outside the window left visible': (A + 'areas.ts', '(effects[node]?.size ?? 0) > 0 || isCopied(node)', 'isCopied(node)', refused('filterFromAbove')),
  'a drop cap left visible': (A + 'areas.ts', 'isSet(style("initial-letter"), "normal")', 'style("initial-letter") === "never"', refused('initialLetter')),
  'a shadow of the first line left visible': (A + 'pseudo.ts', '"::first-line", ', '', refused('firstLineShadow')),
  'a shadow of the selection left visible': (A + 'pseudo.ts', '"::selection", ', '', refused('selectionShadow')),
  'a shadow of the target text left visible': (A + 'pseudo.ts', '"::target-text", ', '', refused('targetTextShadow')),
  'a shadow of a highlight left visible': (A + 'pseudo.ts', ', ...marked, ...highlights]', ', ...marked]', refused('highlightShadow')),
  'a shadow of a spelling error left visible': (A + 'pseudo.ts', '"::spelling-error", ', '', refused('spellingShadow')),
  'a first line outside the window left out': (A + 'areas.ts', 'elementsOf(matched.map(', 'elementsOf(matched.filter(({ laid }) => laid.lines.some((line) => isIn(view, line))).map(', refused('firstLineFromAbove')),
  'the name of a highlight taken as it is': (A + 'pseudo.ts', 'CSS.escape(name)', 'name', kept('highlightColour')),
  'the elements around a slot left out': (A + 'areas.ts', 'return [element, ...slots].map', 'return [element].map', refused('slotShadow')),
  'a filter looked for on the element only': (A + 'areas.ts', 'return own.every((effect) => above.has(effect)) ? above : new Set([...above, ...own]);', 'return new Set(own);', refused('filter')),
  'only the number of matches compared': (A + 'areas.ts', ' || ![...second.matches].every((match) => first.matches.has(match))', '', C + '"two readings of a page differ"'),
  'the second reading left out': (A + 'areas.ts', 'if (placeOf(first)', 'if (Math.random() < 2) return first.areas;\n  if (placeOf(first)', C + '"two readings of a page differ"'),
  'the mask from the first reading only': (A + 'areas.ts', 'return once([...first.areas, ...second.areas, ...ways]);', 'return ways.length < 0 ? [] : first.areas;', C + '"two readings of a page mask a picture"'),
  'a new masked element is no difference': (A + 'areas.ts', 'if (second.areas.some((area) => isIn(second.view, area) && !before.has(area.node))) return undefined;', '', C + '"two readings of a page differ"'),
  'an unavailable comparison taken for an empty one': (A + 'matching.ts', 'if (comparison._tag === "Unavailable") return yield* unavailable;', 'if (comparison._tag === "Unavailable") return { isMatch: () => Effect.succeed(false), inNeighbours: () => Effect.succeed(new Set<number>()), isSecretName: () => Effect.succeed(false) };', UNIT + '"the custodian is missing"'),
  'a comparison that stops taken for an empty one': [(A + 'matching.ts', 'yield* Effect.mapError(comparison.find(texts.join("")), () => unavailable);', 'yield* Effect.orElseSucceed(comparison.find(texts.join("")), () => []);', UNIT + '"the custodian stops answering"'), (A + 'matching.ts', 'if (copy === undefined) return yield* unavailable;', ''), (A + 'matching.ts', 'yield* Effect.mapError(redact({ [name]: shown }, comparison, credentialNames), () => unavailable);', 'yield* Effect.orElseSucceed(redact({ [name]: shown }, comparison, credentialNames), () => ({ [name]: shown }));')],
  'the areas found in one go': (A + 'pause.ts', 'performance.now() - since < longest', 'performance.now() - since < Infinity', UNIT + '"leaves the thread free"'),
  'the pixels worked in one go': (A + 'pause.ts', 'performance.now() - since < longest', 'performance.now() - since < Infinity', './packages/browser/authoring/pixels.test.ts -t "thread"'),
  'names left to their single texts': (A + 'areas.ts', 'if (frame === undefined) for (const index of yield* namedIn({ drawn, pieces, svgs, names }, page, matching, placesIn(shown, around).slack)) found.add(index);', '', masked('blockName|labelledTwo|labelledHidden|alternativeName|contentName|ownedName|chosenName|roleName')),
  'a name without the texts below its ids': (A + 'page.ts', '["aria-labelledby", "aria-owns"]', '[""]', masked('labelledTwo|labelledHidden|ownedName')),
  'a name without its labels': (A + 'page.ts', '...(element.labels ?? []), ', '', text('labelName')),
  'a name without its before and after': (A + 'named.ts', 'drawn.name(laid.node).startsWith("::") ? [shown] : []', '[]', masked('beforeName|afterName')),
  'a name without its chosen option': (A + 'named.ts', 'field !== undefined ? field.texts :', 'field !== undefined ? [] :', text('chosenName')),
  'a name that is drawn nowhere let through': (A + 'named.ts', 'if (!isPlaced(...changedIn(name, copy))) return yield* new NoPicture({ reason: "name" });', '', refused('nameNotDrawn')),
  'words over inline elements left apart': (A + 'joined.ts', 'if (own !== block) ends();', 'ends();', masked('splitInParagraph|wordBreak|slotName|slotAtEnd')),
  'words of neighbouring blocks joined': (A + 'joined.ts', 'if (own !== block) ends();', '', ordinary('(calendar|calendarInOneLine|darkCalendar)')),
  'words of neighbouring cells joined': (A + 'joined.ts', ' && drawn.attribute(node, "role") === undefined', '', ordinary('football')),
  'a text over columns taken at its reported place': (A + 'areas.ts', 'drawnLines.every((line) => isInside(line, places, slack)) ? Effect.succeed([...drawnLines, ...places])', 'places.length > 0 ? Effect.succeed(drawnLines)', one('is missing for columns')),
  'a page that places its texts elsewhere believed': (A + 'areas.ts', 'drawnLines.every((line) => isInside(line, places, slack))', 'places.length > 0', UNIT + '"says place"'),
  'a drawn text without a place let through': (A + 'areas.ts', 'if (places.length === 0) return drawnLines.length === 0 ? Effect.succeed([]) : Effect.fail(displaced);', 'if (places.length === 0) return Effect.succeed(drawnLines);', UNIT + '"says place"'),
  'a text in SVG taken at its reported place': (A + 'areas.ts', 'if (isDrawing) return Effect.succeed(places);', 'if (isDrawing) return Effect.succeed(drawnLines);', masked('svgCut|svgAxis|svgGroupScaled|svgTextLength|svgZoomed|svgPartly')),
  'a stroke around a text in SVG left out': (A + 'page.ts', 'const more = stroke === "none" ? 0 :', 'const more = stroke !== "" ? 0 :', text('svgStroke')),
  'a before over columns taken at its reported place': (A + 'page.ts', 'yield* Effect.forEach(pseudo, ({ node }) => placeOfPseudo(node), { concurrency: sideBySide })', 'pseudo.map(() => [{ x: 0, y: 0, width: 5000, height: 5000 }])', refused('columnsBefore')),
  'names without a ceiling': (A + 'page.ts', 'const mostNamed = 1_048_576;', 'const mostNamed = 100_000_000;', refused('nestedNames')),
  'a text without a ceiling': (A + 'matching.ts', 'if (read.length > mostCompared) return yield* tooLong;', '', UNIT + '"says size"'),
  'a filter of the content of details left visible': (A + 'pseudo.ts', 'if (filter !== "none") return "filter";', '', refused('detailsFilter')),
  'a reflection of the content of details left visible': (A + 'pseudo.ts', 'if (webkitBoxReflect !== "none") return "reflection";', '', refused('detailsReflection')),
  'an open list with labels left visible': (A + 'pseudo.ts', 'getComputedStyle(element).appearance === "base-select"', 'getComputedStyle(element).appearance === "none "', listed('(listOfLabel|listOfGroup)')),
  'a defect of the reading let through': (A + 'areas.ts', '.pipe(Effect.catchDefect(() => Effect.fail(failed)))', '', UNIT + '"says failed"'),
}
F['names in frames left out'] = (A + 'joined.ts', '(isWhole ? 0 : (roots', '(isWhole && drawn.names.length < 200 ? undefined : (roots', text('frameName'))
F['names in closed roots left out'] = (A + 'joined.ts', 'drawn.root(node) === "closed" || ', '', text('closedName'))
F['names in inert parts left out'] = (A + 'joined.ts', 'drawn.attribute(node, "inert") !== undefined || ', '', text('inertName'))
F['names in editable parts left out'] = (A + 'joined.ts', ' || (editable !== undefined && editable.toLowerCase() !== "false")', '', text('editableName'))
F['an open list with labels left visible'] = (A + 'pseudo.ts', 'own.matches("select") && own.matches(":open")', 'own.matches("select") && !own.matches("select")', listed('(listOfLabel|listOfGroup|listOfText)'))
F['names in frames left out'] = (A + 'areas.ts', ': { names: [], isBehind: true };', ': { names: [], isBehind: false };', text('frameName'))
F['names behind a dialog left out'] = (A + 'page.ts', 'document.querySelector("dialog:modal") !== null', 'false', text('nameBehindDialog'))
F['a field apart from its label'] = (A + 'joined.ts', 'drawn.name(node) === "label" || ', '', text('fieldInLabel'))
F['pictures in details with an effect left visible'] = (A + 'areas.ts', 'elementsOf([...covered, ...holders].map(({ node }) => node))', '[]', refused('detailsPicture'))
F['the text of a broken picture taken for an undrawn one'] = (A + 'named.ts', 'for (const text of alternatives) place(text);', '', text('alternativeText'))
F['a pseudo-element larger than its picture refused'] = (A + 'areas.ts', 'drawn.name(node).startsWith("::") || isInside(place, [box], slack)', 'isInside(place, [box], slack)', drawn('(content|marker|markerContent)'))

G = {
  'the 2 pixels left out': (A + 'pixels.ts', 'const margin = 2;', 'const margin = 0;', './packages/browser/authoring/pixels.test.ts -t "covers 2 pixels around"'),
  'a margin that stays with the font size': (A + 'areas.ts', 'const overhang = 0.1;', 'const overhang = 0;', UNIT + '"reach past the lines"'),
  'names without a ceiling': (A + 'page.ts', 'const mostNamed = 1_048_576;', 'const mostNamed = 100_000_000;', refused('longNames')),
}
for name in ['a page that places its texts elsewhere believed', 'a drawn text without a place let through']: G[name] = F[name]
G['a page that places its texts elsewhere believed'] = (*F['a page that places its texts elsewhere believed'][:3], UNIT + '"draws its texts elsewhere"')
G['a drawn text without a place let through'] = (*F['a drawn text without a place let through'][:3], UNIT + '"draws its texts nowhere"')
G['a shadow from outside the window left visible'] = (*F['a shadow from outside the window left visible'][:3], refused('filterAroundFrameAbove'))
G['the areas found in one go'] = (A + 'areas.ts', '(shown) => readShown(shown, documents.indexOf(shown.drawn), { view, documents, matching, pause, page })', '(shown) => Effect.sync(() => Effect.runSync(readShown(shown, documents.indexOf(shown.drawn), { view, documents, matching, pause: Effect.void, page })))', UNIT + '"leaves the thread free"')
F.update(G)

THREAD = '"holds the thread"'
PIXELS = './packages/browser/authoring/pixels.test.ts -t ' + THREAD
PAGE = C + '"5,000 lines"'
BLOCK = 'for (const from = process.threadCpuUsage().user; process.threadCpuUsage().user - from < 100_000; );'
VIEW = 'const view = yield* viewOf(metrics);'
N = {}
for name, test in (('of the recorded page', UNIT + THREAD), ('of the picture', PIXELS), ('of the page in Chrome', PAGE)):
    N[f'a pause that does nothing, {name}'] = (A + 'pause.ts', 'performance.now() - since < longest', 'performance.now() - since < Infinity', test)
N['a block of 100 ms, of the recorded page'] = (A + 'areas.ts', VIEW, VIEW + ' ' + BLOCK, UNIT + THREAD)
N['a block of 100 ms, of the page in Chrome'] = (A + 'areas.ts', VIEW, VIEW + ' ' + BLOCK, PAGE)
N['a block of 100 ms, of the picture'] = (A + 'pixels.ts', 'const raster = yield* rasterOf(data, pause);', BLOCK + ' const raster = yield* rasterOf(data, pause);', PIXELS)
for page in ('tightFont', 'tightFontBefore', 'tightFontInLine', 'tightFontDrawn', 'tightLetters', 'tightWords', 'tightFontAroundSlot'):
    N[f'letters outside their line let through, {page}'] = (A + 'letters.ts', 'if (isOutside) return yield* outside;', '', refused(page))
for page in ('emphasis', 'emphasisInLine'):
    N[f'dots of an emphasis let through, {page}'] = (A + 'letters.ts', 'style.textEmphasisStyle !== "none" || ', '', refused(page))
N['a pseudo-element measured as its element'] = (A + 'letters.ts', 'pseudo === "" ? getComputedStyle(element) : getComputedStyle(element, pseudo)', 'getComputedStyle(element)', refused('tightFontBefore'))
N['a first line measured as its element'] = (A + 'letters.ts', ', ...around.flatMap(firstLinesOf)].some', '].some', refused('tightFontInLine'))
N['the space between letters left out'] = (A + 'letters.ts', 'letterSpacing: letterSpacing === "normal" ? "0px" : letterSpacing', 'letterSpacing: "0px"', refused('tightLetters'))
N['the space between words left out'] = (A + 'letters.ts', 'Math.max(past, -between)', 'past', refused('tightWords'))
N['the slots around a text left out'] = (A + 'letters.ts', 'around.flatMap(firstLinesOf)', 'around.slice(0, 1).flatMap(firstLinesOf)', refused('tightFontAroundSlot'))
N['an underline higher than 2 pixels'] = ('fixtures/site/pictures.ts', 'text-decoration:underline red;', 'text-decoration:underline red 8px;', one('leaves only one line'))
for name in ('the areas found in one go', 'the pixels worked in one go'): F.pop(name)
F['a margin that stays with the font size'] = (A + 'letters.ts', 'export const overhang = 0.1;', 'export const overhang = 0;', UNIT + '"reach past the lines"')
F = {**N, **F}
