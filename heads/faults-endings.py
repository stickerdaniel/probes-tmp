S='packages/browser/authoring/cookie-store.ts'
C='packages/browser/authoring/cookies.ts'
O='packages/browser/authoring/observation.ts'
R='packages/browser/authoring/recorder.ts'
M='packages/mirror/capture.ts'
F = {
  'every change blamed on a reply of any cookie': (C, '  told.name === change.name &&\n', ''),
  'the last reply explains a later or earlier change': (C, '  isAround(told.at, change);', '  true;'),
  'a deletion at another path explains': (C, '''  (told.path?.startsWith("/") !== true || told.path === change.path) &&\n''', ''),
  'a deletion at another domain explains': (C, 'bareDomain(told.domain) === bareDomain(change.domain))', 'true)'),
  'a set explains a deletion': (C, '  told.change === change.change &&\n', ''),
  'any value explains a set': (C, '(told.change === "deleted" || told.value === change.value)', 'true'),
  'a reply is told twice': (C, ' && !told.some((one) => explains(one, change))', ''),
  'Clear-Site-Data is ignored': (C, 'chain.cleared.push(clears(reply.headers) ? now : undefined)', 'chain.cleared.push(undefined)'),
  'cookies of foreign sites are named': (C, '[...hosts].some((host) => isSentTo(change.domain, host)) && ', ''),
  'cookies of subdomains are named': (C, 'host === bareDomain(domain) || (domain.startsWith(".") && host.endsWith(`.${bareDomain(domain)}`))', 'host === bareDomain(domain) || bareDomain(domain).endsWith(host)'),
  'expiry is not told': (S, 'isOver(cookie, now) ? "expiry" : "unheard"', '"unheard"'),
  'everything with an expiry is over': (S, 'expires > 0 && expires * 1000 <= now', 'expires > 0'),
  'httpOnly left out': (S, '{ expires: expires * 1000 } : {}), httpOnly,', '{ expires: expires * 1000 } : {}), httpOnly: false,'),
  'a closed window is not noticed': (C, 'windows.size === 0) closings.push(now);', 'windows.size === 0) return;'),
  'any closed window is the last one': (C, 'windows.delete(window) && windows.size === 0', 'windows.delete(window)'),
  'a hidden tab is a window': (R, 'if (unplaced.delete(opened) && Option.isSome(Option.flatMap(found, Windowed)))', 'if (unplaced.delete(opened))'),
  'sites that the page asks count': (C, 'sent.request.isSameSite === true && event.sessionId === page', 'event.sessionId === page'),
  'requests of the site do not count': (C, 'if (sent.request.isSameSite === true && event.sessionId === page) visits(sent.request.url);', ''),
  'other session cookies may stay': (S, 'const isLastWindow = !listed.cookies.some(isOfWindow);', 'const isLastWindow = true;'),
  'a last window without a closed one': (C, 'isOfLastWindow && closings.some((at) => isAround(at, change, sameLook))', 'isOfLastWindow'),
  'the last window takes dated cookies too': (S, 'isLastWindow && isOfWindow(cookie)', 'isLastWindow'),
  'the value is not masked': (O, 'value: marked(valueMark(marks, value))', 'value: marked(value)'),
  'an unread list reads compared': (S, 'isCompared: () => isWhole && isLastRead', 'isCompared: () => true'),
  'sent is all that Chrome looked at': (C, '(noted(cookie.value) && blockedReasons.length === 0 ? shared(cookie) : [])', '(noted(cookie.value) ? shared(cookie) : [])'),
  'the name of a sent cookie is not masked': (O, 'Effect.tap(inName(name, "=x")', 'Effect.tap(Effect.succeed(marked(name))'),
  'a request without news of its cookies reads none': (O, '...(withCookies === undefined ? {} : { cookies: yield* namesOf(withCookies) })', 'cookies: yield* namesOf(withCookies ?? [])'),
  'only the last look counts': (R, 'Effect.forever(Effect.andThen(Effect.sleep(lookAtCookies), looksAtCookies))', 'Effect.never'),
  'no last look': (R, '      yield* Fiber.interrupt(looking);\n      yield* looksAtCookies;\n', '      yield* Fiber.interrupt(looking);\n'),
  'the sent cookies are not stored': (M, 'method, address, status, headers, cookies }), { sent', 'method, address, status, headers }), { sent'),
}
