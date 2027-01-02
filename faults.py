D = "apps/desktop/src/effect/"
F = {
    "no account counts as there from before": (D + "connecting.ts", "(takesSeveral(known, integration) ? (known.accounts ?? [])", "(takesSeveral(known, integration) ? []"),
    "a second account of a site with one place is offered": (D + "pages/Accounts.ts", "canStart && takesSeveral(known, held.integration)", "canStart"),
    "another account is never offered": (D + "pages/Accounts.ts", "canStart && takesSeveral(known, held.integration)", "false"),
    "another account repairs the one of the row": (D + "pages/Accounts.ts", "target: { integration: held.integration, account: null }", "target: { integration: held.integration, account: held.selector }"),
    "a running sign-in of another account has no row": (D + "pages/Accounts.ts", "isRunning(signIn) && newcomerOf(known, signIn) !== null", "isRunning(signIn) && known.accounts?.some((held) => held.integration === signIn.integration) === true"),
    "the focus goes to the first account": (D + "pages/Accounts.ts", "some((held) => held.selector === selector) !== true) ?? added[0]", "some((held) => held.selector === selector) === true) ?? added[0]"),
    "a second message moves the focus again": (D + "pages/Accounts.ts", "focused !== null && shows($.model.known) && !shows(known)", "focused !== null && !shows(known)"),
    "the dialog locks a connected integration with several accounts": (D + "sign-in.ts", "holder === null || takesSeveral(drawn, integration)", "holder === null"),
    "the dialog opens every connected integration": (D + "sign-in.ts", "holder === null || takesSeveral(drawn, integration)", "holder === null || drawn !== null"),
    "the dialog does not say that it is another account": (D + "sign-in.ts", "holder !== null ? connectCopy.another : ", ""),
    "a narrow header shows the long button": (D + "sign-in.ts", "max-[30rem]:sr-only", "max-[20rem]:sr-only"),
    "delete in the list only opens the page": (D + "App.ts", '{ entry: wanted.entry, removal: "dialog" }', "{}"),
    "the page asks again on a later visit": (D + "App.ts", "renews, wanted: null, ...(offers", "renews, ...(offers"),
    "activity of the list opens the account": (D + "App.ts", "AppRoute.AccountActivity({ params: { account } })", "AppRoute.Account({ params: { selector: account } })"),
    "the list deletes without the register": (D + "deletion.ts", 'entry === "remove" || areOpen(stores, "accounts")', 'entry === "remove" || stores !== undefined'),
}
