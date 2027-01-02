S='apps/desktop/src/effect/'
F={
 'a code too large takes the view down':(S+'sign-in.ts','code === null || !isDrawable(code) ? null','code === null ? null'),
 'a hidden window renews':(S+'connecting.ts','return isSeen ? renewed(known, held) :','return isSeen !== null ? renewed(known, held) :'),
 'a window that comes back renews nothing':(S+'connecting.ts','return held?.step._tag === "Lapsed" ? renewed(known, held) : known;','return known;'),
 'a hidden window is never waited for':(S+'accounts.ts','Effect.suspend(() => (isSeen() ? Effect.void :','Effect.suspend(() => (isSeen !== undefined ? Effect.void :'),
 'a hidden code comes back after its dialog closed':(S+'connecting.ts','if (unseen?.step._tag === "Lapsed") return gone(known, unseen, unseen.account);\n',''),
 'a browser page or a field renews':(S+'connecting.ts','!showedCode(held) || held.chosenAt','!(held.step._tag === "Stepping" || tookStep(held.step)) || held.chosenAt'),
 'a second number goes along':(S+'phone.ts','{1,8})\\/(?=[^\\/]*$)/','+)\\/(?=[^\\/]*$)/'),
 'a second slash is left out':(S+'phone.ts','\\/(?=[^\\/]*$)/, "$1")','\\//, "$1").replaceAll("/", "")'),
 'the German slash is refused':(S+'phone.ts','    .replace(/^(\\+?[0-9]{1,8})\\/(?=[^\\/]*$)/, "$1");','    .normalize();'),
 'the window remembers the number':(S+'phone.ts','autocomplete: "off"','autocomplete: "tel"'),
 'the renewed sign-in is interrupted with its follow':(S+'accounts.ts','Effect.forkDetach(Effect.interruptible(begin(renewal)))','Effect.interruptible(begin(renewal))'),
}
