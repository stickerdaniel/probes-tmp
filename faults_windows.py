T = ("-p", "ownmcp", "--bin", "ownmcp", "--", "a_second_start_after_an_update")
M = "apps/desktop/src-tauri/src/main.rs"
F = {
    "a second start keeps --background although somebody saw the window": (M, "(quiet || argument != BACKGROUND)", "(quiet || !argument.is_empty())", *T),
    "the note does not say whether the window was hidden": (M, "    app.state::<Background>().0.store(hidden, Ordering::SeqCst);\n    if settings {", "    let _ = hidden;\n    if settings {", *T),
}
