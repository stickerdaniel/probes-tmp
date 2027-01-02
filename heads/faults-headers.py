V='packages/browser/authoring/header-values.ts'
O='packages/browser/authoring/observation.ts'
C='packages/browser/authoring/cookies.ts'
T='packages/browser/authoring/typed.ts'
F = {
  'a code of four digits is shown': (V, '/\\d{4}/u', '/\\d{5}/u'),
  'a code in two parts is shown': (V, 'value.replace(/[\\s-]/gu, "")', 'value'),
  'a long value is shown': (V, 'value.length < linkedFrom && ', ''),
  'a mix of letters and digits is shown': (V, '!isMixed(value) && ', ''),
  'a name with pin, 2fa or code': (V, ' && !secretWord.test(name)', ''),
  'a credential word in the name': (V, ' && !issuing.test(name)', ''),
  'a value that a cookie has too': (V, ' && !cookies.has(value)', ''),
  'only sent cookies count': (C, '    for (const { value } of told) noted(value);\n', ''),
  'typed value is shown': (O, 'typed.inText(value) === value && ', ''),
  'short values link': (V, 'const linkedFrom = 8;', 'const linkedFrom = 1;'),
  'two cookies link': (V, 'told === undefined || found.size > 1', 'told === undefined'),
  'quotes stay': (V, '? value.slice(1, -1) : value', '? value : value'),
  'encoding stays': (V, 'decodeURIComponent(unquoted(value))', 'unquoted(value)'),
  'cookie name in clear': (O, '[cookie:${yield* inName(found.cookie, "=x")}:', '[cookie:${found.cookie}:'),
  'the link shows the value': (O, 'if (found !== undefined) links[name] = marked(`${found.scheme}[cookie:', 'if (found !== undefined) links[name] = marked(`${value}[cookie:'),
  'a header without the quotes reads raw': (V, 'return "unquote";', 'return "raw";'),
  'a decoded value reads unquote': (V, '"decode" : undefined', '"unquote" : undefined'),
  'later texts stay': ('packages/browser/authoring/runner.ts', 'typed: [...typed],', 'typed: input.action === "type" ? [input.text] : [],'),
  'short later texts are named': (T, 'number === current || text.trim().length >= laterFrom', 'true'),
  'the short end of several turns stays in their own recording': (T, 'current !== undefined || isKept(turn)', 'isKept(turn)'),
  'own short text stays': (T, 'number === current || text.trim().length >= laterFrom', 'text.trim().length >= laterFrom'),
  'number of the first action': (T, 'return number;\n  };', 'return 1;\n  };'),
}
