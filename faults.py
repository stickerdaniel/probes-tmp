P='packages/browser/proof.ts'
T='packages/browser/proof.test.ts'
F={
 'no second proof':(P,'    if (subject === undefined && identity._tag !== "Anonymous") yield* again;\n','',T),
 'a second proof after a write':(P,'    if (subject === undefined && identity._tag !== "Anonymous") yield* again;\n','    if (identity._tag !== "Anonymous") yield* again;\n',T),
 'a refused subject passes':(P,'reply.status === subject.mismatch) return yield* changed;','reply.status === subject.mismatch) return reply;',T),
 'a 429 proves':(P,'reply.status === 429','reply.status === 430',T),
 'a write without a condition':(P,'effect === "read" || (request.subject !== undefined && "provider" in request.subject)','true',T),
 'the subject of the reply is not read':(P,'subjectOf(reply.body, subject.reply) !== identity.subject','subjectOf(reply.body, subject.reply) === undefined',T),
}
