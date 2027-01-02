S='apps/engine/src/stepping.ts'
C='apps/engine/src/connect.ts'
T='./apps/engine/src/stepping.test.ts'
W='./apps/engine/src/step-windows.test.ts'
F={
 'logs the defect of a source':(C,'${described(Cause.squash(exit.cause))}','${Cause.pretty(exit.cause)}',T,'-t','a bridge that breaks'),
 'puts a value into the error for other names':(C,'return yield* Effect.fail(wrongValues);','return yield* Effect.fail({ ...wrongValues, detail: Object.values(values).map((value) => Redacted.value(value)).join() } as typeof wrongValues);',T,'-t','stay with the person'),
 'leaves the site out of the check of a page':(S,'allowsStep(source.places, step, site)','allowsStep(source.places, step, undefined)',T,'-t','a page beside it'),
 'waits without end for the bridge':(S,'yield* Effect.timeoutOption(signIn.over(untold.offer, untold.cause), toldWithin)','yield* signIn.over(untold.offer, untold.cause)',W,'-t','never takes the end'),
 'waits less than five seconds for the bridge':(S,'const toldWithin = Duration.seconds(5);','const toldWithin = Duration.seconds(4);',W,'-t','never takes the end'),
 'pauses for a year':(S,'Math.min(Duration.toMillis(end.retryAfter), longestPause)','Duration.toMillis(end.retryAfter)',T,'-t','of one day'),
 'raises the window of a step that is over':(C,'shown?.taken === false && shown.step.raise','shown !== undefined && shown.step.raise',W,'-t','stays where it is'),
 'keeps the value while it waits':(C,'Effect.flatMap(handedOver(attempt, step, values), checked);','Effect.flatMap(handedOver(attempt, step, values), (given) => Effect.tap(checked(given), () => Effect.sync(() => void Object.keys(values))));',T,'-t','keeps no value'),
}
F['takes two values at once']=(C,'if (!(yield* moved(held, { _tag: "Taken" }))) return yield* Effect.fail(wrongStep);','yield* moved(held, { _tag: "Taken" });',T,'-t','two values at once')
