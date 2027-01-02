V="packages/format/visits.ts"; U="./packages/format/visits.test.ts"; C="./packages/browser/test/sections.ts -t 'starts late'"
F={
"the reader and the cut have one limit":(V,"readerMs: 53_000","readerMs: 55_000",U),
"the reader and the cut have one limit, in Chrome":(V,"readerMs: 53_000","readerMs: 55_000",C),
"a page starts up to 55 s":(V,"lastStartMs: 45_000","lastStartMs: 55_000",U),
"no page starts after 40 s":(V,"lastStartMs: 45_000","lastStartMs: 40_000",U),
"a page has no end":(V,"notAfter - readAt)","600_000)",U),
"a page starts at any time":(V,"readAt - begun > visitBounds.lastStartMs","false",U),
}
