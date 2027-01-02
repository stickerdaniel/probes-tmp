A='packages/browser/authoring/'
T='./packages/browser/authoring/taught.test.ts -t "was cut"'
F={'a cut text keeps its end':(A+'taught.ts','return body.state === "cut" ? { ...whole, text: withoutEnd(whole.text, divided) } : whole;','return whole;',T),
'the end is as long as the secret':(A+'taught.ts','const widestSpelling = 12;','const widestSpelling = 1;',T),
'a whole text loses its end':(A+'taught.ts','return body.state === "cut" ? { ...whole','return body.state !== "outline" ? { ...whole',T),
'the first secret measures the end':(A+'taught.ts','credentials.reduce((longest, { value }) => Math.max(longest, value.length), 0)','(credentials[0]?.value.length ?? 0)',T)}
