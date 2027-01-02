_t = 'apps/engine/src/typed-value.ts'
F = {
 'draws code points in place of letters': (_t, 'Array.from(letters.segment(text.join("")), ({ segment }) => segment)', '[...text]', './apps/engine/src/typed-value.test.ts'),
 'types the letter of F1 on the console': (_t, '/[@-Z\\\\-~]/u', '/[@-~]/u', './apps/engine/src/typed-value.test.ts'),
 'counts letters in place of columns': (_t, 'Bun.stringWidth(before.slice(kept).join(""))', 'before.length - kept', './apps/engine/src/typed-value.test.ts'),
 'leaves the erased characters': (_t, '"\\b \\b".repeat(Bun.stringWidth(before.slice(kept).join(""))) + ', '', './apps/engine/src/typed-value.test.ts'),
 'keeps raw mode after the value': (_t, 'input.setRawMode(false);', '', './apps/engine/src/step-command.test.ts'),
 'takes the LF after a CR as a second Enter': (_t, 'afterReturn && character === "\\n"', 'false', './apps/engine/src/typed-value.test.ts', './apps/engine/src/step-command.test.ts'),
 'ends at Ctrl-D after text': (_t, 'typing.text.length === 0 ? "ended" : "more"', '"ended"', './apps/engine/src/typed-value.test.ts', './apps/engine/src/step-command.test.ts'),
 'fails by itself after the value': ('apps/engine/src/step-command.ts', 'if (values !== undefined) return yield* engine(steps)("step value", { attempt, step: step.id, values: Object.fromEntries(step.fields.flatMap(({ name: field }, index) => (values[index] === undefined ? [] : [[field, values[index]]]))) });', 'if (values !== undefined) return yield* Effect.raceFirst(engine(steps)("step value", { attempt, step: step.id, values: Object.fromEntries(step.fields.flatMap(({ name: field }, index) => (values[index] === undefined ? [] : [[field, values[index]]]))) }), Effect.andThen(Effect.sleep(50), Effect.fail(unreadable)));', './apps/engine/src/step-command.test.ts', '-t', 'gives the terminal back'),
}
