use std::{env, path::PathBuf, process::Command};
fn main() {
    if env::var("CARGO_CFG_TARGET_OS").unwrap() != "linux" {
        return;
    }
    let dir = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    assert!(
        Command::new("cc")
            .args(["-Os", "-c", "login.c", "-o"])
            .arg(dir.join("login.o"))
            .status()
            .unwrap()
            .success()
    );
    assert!(
        Command::new("ar")
            .arg("rcs")
            .arg(dir.join("liblogin.a"))
            .arg(dir.join("login.o"))
            .status()
            .unwrap()
            .success()
    );
    println!("cargo:rustc-link-search=native={}", dir.display());
    println!("cargo:rustc-link-lib=static=login");
    println!("cargo:rerun-if-changed=login.c");
}
