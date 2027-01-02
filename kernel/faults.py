P="packages/core/page-press.ts"; R="packages/core/recipe.ts"; T=["packages/core/page-press.test.ts"]
F={
"an open question ends as done":[(P,'if (did.state !== "done") return yield* new Ended({ value: did });','',T)],
"the fields of an open question fall away":[(P,'new Ended({ value: did })','new Ended({ value: { state: did.state } })',T)],
"a reading form is a change":[("packages/format/document.ts",'own(presses, task.press)?.effect === "write"','own(presses, task.press) !== undefined',T)],
"the answers stay behind":[(R,'...(answers === undefined ? {} : { answers }),','',T)],
"the box is kept whenever the field is named":[(R,'own(input, unless) === true','own(input, unless) !== undefined',T)],
}
