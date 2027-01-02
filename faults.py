T = 'packages/browser/authoring/typed.ts'
E = 'packages/browser/authoring/entered.ts'
R = 'packages/core/redact.ts'
r = './packages/browser/authoring/recorder.test.ts -t "with one character per field|holds no value that a person typed"'
b = './packages/core/redact.test.ts -t "Base64"'
F = {
  'a row of characters is no text in JSON': (T, 'inNode(withoutRows(node), 0)', 'inNode(node, 0)', r),
  'a row of characters is no text in a text of JSON': (T, 'inNode(withoutRows(inner), depth + 1)', 'inNode(inner, depth + 1)', r),
  'a row of characters is no text in a form': (T, '    for (const at of inFields(all.map(([word]) => word)))', '    for (const at of inFields([]))', r),
  'only neighbours carry a row': (T, 'const widestStep = 4;', 'const widestStep = 1;', r),
  'only the whole row counts': (T, 'if (row.length >= rowFrom) for', 'if (rows.includes(row)) for', r),
  'three characters are a row': (T, 'const rowFrom = 4;', 'const rowFrom = 3;', r),
  'the order does not count': (T, 'rows.some((typed) => typed.includes(row + next))', 'rows.some((typed) => typed.includes(next))', r),
  'a row goes on across another text': (T, ': [...before, ""]), [""]', ': before), [""]', r),
  'a person types no row': (E, '{ mark, rows: long }', '{ mark }', r),
  'base64 at one place only': (R, '[0, 1, 2].flatMap((before)', '[0].flatMap((before)', b),
  'base64 without the letters around it': (R, 'while (start > reach && isOfBase64(text, start - 1)) start -= 1;', '', b),
  'base64 without what follows': (R, 'while (end < text.length && isOfBase64(text, end)) end += 1;', '', b),
  'no base64 for addresses': (R, 'return [core, core.replaceAll("+", "-").replaceAll("/", "_")];', 'return [core];', b),
}
