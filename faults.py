e = './apps/engine/test/browsers.ts -t "refuses the extension of OwnMCP"'
o = './apps/engine/test/browsers.ts -t "a tab is open in the Chrome of a"'
b = './packages/browser/empty-extension.test.ts'
L = 'apps/engine/src/lease.ts'
F = {
 'no window helps': (L, '''        const window = yield* desktopTarget(chrome, "about:blank", own, { windowState: "minimized" });
        yield* hiddenTarget(chrome, unavailable, own);
        yield* chrome.call("Target.closeTarget", window, undefined, answerWithin);
''', '', e),
 'the window stays': (L, '        yield* chrome.call("Target.closeTarget", window, undefined, answerWithin);\n', '', e),
 'the window is gone before the hidden tab': (L, '''        yield* hiddenTarget(chrome, unavailable, own);
        yield* chrome.call("Target.closeTarget", window, undefined, answerWithin);
''', '        yield* chrome.call("Target.closeTarget", window, undefined, answerWithin);\n', e),
 'the empty tab closes first': (L, '''    const close = yield* programsRefused(chrome, unavailable, empty);
    const { targetId } = yield* hiddenTarget(chrome, unavailable, own);
    yield* close;
''', '''    yield* yield* programsRefused(chrome, unavailable, empty);
    const { targetId } = yield* hiddenTarget(chrome, unavailable, own);
''', o),
 'nobody waits for the worker': ('packages/browser/empty-extension.ts', '''    yield* Effect.timeoutOrElse(started, { duration: workerWithin, orElse''', '''    if (id === "") yield* Effect.timeoutOrElse(started, { duration: workerWithin, orElse''', b),
 'the worker of another extension counts': ('packages/browser/empty-extension.ts', '.startsWith(`chrome-extension://${id}/`)', '.startsWith("chrome-extension://")', b),
}
