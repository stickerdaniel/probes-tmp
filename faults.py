B='packages/bridge-sdk/attempt.ts'
N='apps/engine/src/connect.ts'
G='apps/engine/src/stepping.ts'
F={
 'a code of 3 digits is allowed':(B,'minimum: 4, maximum: 8','minimum: 3, maximum: 8'),
 'a code of 9 digits is allowed':(B,'minimum: 4, maximum: 8','minimum: 4, maximum: 9'),
 'half a digit is allowed':(B,'Schema.Int.check(Schema.isBetween','Schema.Number.check(Schema.isBetween'),
 'a password can have a length':(B,'length === undefined || kind === "code"','length === undefined || kind !== undefined'),
 'a field without a kind can have a length':(B,'length === undefined || kind === "code"','length === undefined || kind === undefined || kind === "code"'),
 'a typed code has no end of the provider':(B,'  Input: { ...asked, expiresAt: Schema.optionalKey(Instant) },','  Input: asked,'),
 'the end of a typed code does not count':(G,'(step._tag === "Display" || step._tag === "Input") && step.expiresAt','step._tag === "Display" && step.expiresAt'),
 'a code of the wrong length goes to the bridge':(N,'value.length === length && /^[0-9]+$/.test(value)','/^[0-9]+$/.test(value)'),
 'a code with a letter goes to the bridge':(N,'value.length === length && /^[0-9]+$/.test(value)','value.length === length'),
 'a code of unknown length has to be digits':(N,'kind !== "code" || length === undefined ||','kind !== "code" || '),
 'a phone number in any form goes to the bridge':(N,'return isPhoneNumber(value) ? [] : [wrongNumber];','return [];'),
}
