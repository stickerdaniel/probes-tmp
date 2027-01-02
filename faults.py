A='packages/bridge-sdk/attempt.ts'
F={
 'a code to scan has no upper limit':(A,'Schema.Struct({ qr: ScannedText,','Schema.Struct({ qr: Id,'),
 'the limit counts letters':(A,'new TextEncoder().encode(text).length <= largestQrCode','text.length <= largestQrCode'),
 'a code to type has no upper limit':(A,'Schema.Struct({ text: TypedText })','Schema.Struct({ text: Id })'),
 'a code to type beside one to scan has no upper limit':(A,'text: Schema.optionalKey(TypedText)','text: Schema.optionalKey(Id)'),
}
