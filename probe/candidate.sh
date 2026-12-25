#!/usr/bin/env bash
set -euo pipefail
f=apps/engine/launcher/src/lib.rs
sed -i 's/        fn GetStdHandle(which: u32) -> Handle;/        fn GetConsoleCP() -> u32;\n        fn GetStdHandle(which: u32) -> Handle;/; s/    pub fn keep_standard_handles_private() {/    pub fn has_console() -> bool {\n        unsafe { GetConsoleCP() != 0 }\n    }\n\n    pub fn keep_standard_handles_private() {/; s/^    handles::keep_standard_handles_private();/    use std::os::windows::process::CommandExt;\n    if !handles::has_console() {\n        command.creation_flags(0x0800_0000);\n    }\n    handles::keep_standard_handles_private();/' "$f"
git diff "$f"
