use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::os::windows::process::CommandExt;
use std::path::PathBuf;
use std::process::{Command, Stdio, exit};
use std::time::Duration;
const VERSION: &str = env!("V");
fn beside(name: &str) -> PathBuf { std::env::current_exe().unwrap().with_file_name(name) }
fn port() -> u16 { std::env::var("HELD_PORT").ok().and_then(|p| p.parse().ok()).unwrap_or(47321) }
fn log(text: &str) {
    if let Ok(file) = std::env::var("HELD_LOG") {
        let at = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_millis();
        if let Ok(mut f) = std::fs::OpenOptions::new().append(true).create(true).open(file) { let _ = writeln!(f, "{at} v{VERSION} {} {text}", std::process::id()); }
    }
}
fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let mode = args.first().map(String::as_str).unwrap_or("");
    let name = std::env::args().next().unwrap().to_lowercase();
    let quiet = 0x0800_0000;
    if name.ends_with("ownmcp-desktop.exe") {
        log(&format!("desktop starts {args:?}"));
        if TcpStream::connect(("127.0.0.1", port())).is_ok() { log("desktop finds a running one"); exit(0); }
        let mut child = Command::new(beside("ownmcp-engine.exe")).arg("daemon").stdin(Stdio::piped()).stdout(Stdio::null()).stderr(Stdio::null()).creation_flags(quiet).spawn().unwrap();
        let kept = child.stdin.take();
        let _ = child.wait();
        drop(kept);
        log("desktop: engine ended");
        loop { std::thread::sleep(Duration::from_secs(60)); }
    }
    if name.ends_with("ownmcp-engine.exe") && mode == "daemon" {
        let listener = match TcpListener::bind(("127.0.0.1", port())) { Ok(l) => l, Err(e) => { log(&format!("engine cannot listen {e}")); exit(3) } };
        log("engine listens");
        std::thread::spawn(|| { let mut b = [0; 1]; let _ = std::io::stdin().read(&mut b); log("engine: parent gone"); exit(0) });
        let mut held = vec![];
        for s in listener.incoming().flatten() { let mut s = s; let _ = writeln!(s, "v{VERSION}"); held.push(s); }
    }
    if name.ends_with("ownmcp-engine.exe") && mode == "stdio" {
        for turn in 0..250 {
            if let Ok(mut s) = TcpStream::connect(("127.0.0.1", port())) {
                let mut b = [0; 16];
                let n = s.read(&mut b).unwrap_or(0);
                println!("{}", String::from_utf8_lossy(&b[..n]).trim());
                let _ = std::io::stdout().flush();
                let _ = s.read(&mut b);
                exit(1);
            }
            if turn == 0 { let started = Command::new(beside("ownmcp-desktop.exe")).arg("--background").stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).creation_flags(quiet).spawn().is_ok(); log(&format!("stdio starts the app: {started}")); }
            std::thread::sleep(Duration::from_millis(100));
        }
        exit(2);
    }
    if name.ends_with("ownmcp-stdio.exe") {
        let ended = Command::new(beside("ownmcp-engine.exe")).arg("stdio").creation_flags(quiet).status();
        exit(ended.ok().and_then(|s| s.code()).unwrap_or(75));
    }
    if mode == "hold" { loop { std::thread::sleep(Duration::from_secs(60)); } }
    println!("v{VERSION}");
}
