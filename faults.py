F = {
    "the list says one for every site": ("apps/engine/src/catalog-actions.ts", "accounts: accountsAt(sources, id)", 'accounts: "one" as const'),
    "the list says several for every site": ("apps/engine/src/catalog-actions.ts", "accounts: accountsAt(sources, id)", 'accounts: "several" as const'),
    "a site without a source takes several": ("apps/engine/src/sign-in-steps.ts", 'onNone: () => "one"', 'onNone: () => "several"'),
    "the limit follows another value": ("apps/engine/src/connect.ts", 'accountsAt(sources, integration) === "several"', 'accountsAt(sources, integration) === "one"'),
}
