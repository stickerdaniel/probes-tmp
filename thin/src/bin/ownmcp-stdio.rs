#![allow(unsafe_code)]
use chrono::{DateTime, SecondsFormat, Utc};
use serde_json::Value;
use std::{
    env,
    io::{self, BufRead, BufReader, Read, Write},
    path::{Path, PathBuf},
    process::{Command, Stdio},
    sync::mpsc,
    thread,
    time::{Duration, Instant, SystemTime},
};
#[cfg(unix)]
#[path = "../unix.rs"]
mod platform;
#[cfg(windows)]
#[path = "../windows.rs"]
mod platform;
use platform::{Stream, dial, target};
type ErrMsg = (i32, String);
type R<T> = Result<T, ErrMsg>;
const HELP: &str = "USAGE\n  ownmcp-engine stdio [flags]\n\nFLAGS\n  --client-profile string    \n\nGLOBAL FLAGS\n  --help, -h       Show help information\n  --version, -v    Show version information";
fn not_running() -> ErrMsg {
    (3, "DesktopAppNotRunning (desktop_app_not_running): The desktop app is not running.".into())
}
fn unread() -> ErrMsg {
    (1, "OutputUnread: The client stopped taking the output.".into())
}
fn unavailable(path: &Path, r: impl std::fmt::Display) -> ErrMsg {
    (7, format!("EndpointUnavailable: {}: {r}", path.display()))
}
fn log(level: &str, fiber: u8, s: &str) {
    let now = DateTime::<Utc>::from(SystemTime::now()).to_rfc3339_opts(SecondsFormat::Millis, true);
    eprintln!("timestamp={now} level={level} fiber=#{fiber} message={}", serde_json::to_string(s).unwrap());
}
fn valid(s: &str) -> bool {
    s.len() > 0
        && s.len() <= 32
        && s.as_bytes().iter().all(|&b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == 45)
        && s.as_bytes()[0] != 45
        && s.as_bytes()[s.len() - 1] != 45
}
fn usage(s: String) -> ErrMsg {
    (2, format!("{HELP}\n\nERROR\n  {s}"))
}
fn parse() -> R<Option<String>> {
    let args: Vec<String> = env::args().skip(1).collect();
    if args.iter().any(|a| a == "--help" || a == "-h") {
        return Err((0, HELP.into()));
    }
    if args.iter().any(|a| a == "--version" || a == "-v") {
        return Err((0, "ownmcp-engine v0.1.0".into()));
    }
    let mut i = args.into_iter();
    let mut values = Vec::new();
    while let Some(a) = i.next() {
        let v = if a == "--client-profile" {
            i.next()
                .ok_or_else(|| usage("Missing value for flag --client-profile. Expected: string".into()))?
        } else if let Some(v) = a.strip_prefix("--client-profile=") {
            v.into()
        } else if a == "--" {
            if let Some(a) = i.next() {
                return Err(usage(format!("Unexpected positional argument: {a:?}")));
            }
            break;
        } else if a.starts_with("-") {
            return Err(usage(format!("Unrecognized flag: {a} in command ownmcp-engine stdio")));
        } else {
            return Err(usage(format!("Unexpected positional argument: {a:?}")));
        };
        values.push(v)
    }
    if values.len() > 1 {
        return Err(usage(format!(
            "Invalid value for flag --client-profile: \"{} occurrences\". Expected: at most 1 value",
            values.len()
        )));
    }
    if let Some(v) = values.first() {
        if !valid(v) {
            return Err(usage(format!(
                "Invalid value for flag --client-profile: {v:?}. Expected: Schema validation failed: Expected a string matching the RegExp ^[a-z0-9](?:[a-z0-9-]{{0,30}}[a-z0-9])?$"
            )));
        }
    }
    Ok(values.pop())
}
fn profile_check(mut s: Stream, name: &str) -> R<()> {
    let stamp = SystemTime::now().duration_since(SystemTime::UNIX_EPOCH).unwrap().as_nanos() ^ (u128::from(std::process::id()) << 80);
    let req = serde_json::json!({"_tag":"Request","id":0,"tag":"client list","payload":{},"traceId":format!("{stamp:032x}"),"spanId":format!("{:016x}",stamp as u64),"sampled":true,"headers":[]});
    if write!(s, "ownmcp rpc\n{req}\n").is_err() {
        return Ok(());
    }
    let (_stop, wait) = mpsc::channel::<()>();
    if let Ok(mut ping) = s.try_clone() {
        thread::spawn(move || {
            while matches!(wait.recv_timeout(Duration::from_secs(5)), Err(mpsc::RecvTimeoutError::Timeout)) {
                if ping.write_all(b"{\"_tag\":\"Ping\"}\n").is_err() {
                    break;
                }
            }
        });
    }
    let mut r = BufReader::new(s);
    let mut line = String::new();
    loop {
        line.clear();
        if !matches!(r.read_line(&mut line),Ok(n) if n>0) {
            return Ok(());
        }
        let Ok(msg) = serde_json::from_str::<Value>(&line) else { return Ok(()) };
        if msg["_tag"] != "Exit" {
            if msg["_tag"] == "Defect" || msg["_tag"] == "ClientProtocolError" {
                return Ok(());
            }
            continue;
        }
        if msg["requestId"].as_u64() != Some(0) {
            continue;
        }
        let exit = &msg["exit"];
        if exit["_tag"] != "Success" {
            return Ok(());
        }
        let Some(ps) = exit["value"]["profiles"].as_array() else { return Ok(()) };
        if !exit["value"].as_object().is_some_and(|obj| obj.keys().all(|k| k == "profiles"))
            || !ps.iter().all(|p| {
                p.as_object()
                    .is_some_and(|obj| obj.keys().all(|k| matches!(k.as_str(), "id" | "label" | "desktopControl" | "usedAt")))
                    && p["id"].as_str().is_some_and(valid)
                    && p["desktopControl"].is_boolean()
                    && p.get("label").is_none_or(Value::is_string)
                    && p.get("usedAt").is_none_or(|v| {
                        v.as_str()
                            .is_some_and(|s| DateTime::parse_from_rfc3339(s).is_ok() || chrono::NaiveDate::parse_from_str(s, "%Y-%m-%d").is_ok())
                    })
            })
        {
            return Ok(());
        }
        if ps.iter().any(|p| p["id"] == name) {
            return Ok(());
        }
        return Err((8, format!("ClientProfileUnknown: No client profile is named {name} on this device.")));
    }
}
fn reach(profile: Option<String>, launcher: PathBuf, deadline: Instant) -> R<(PathBuf, Stream)> {
    let check = || if Instant::now() >= deadline { Err(not_running()) } else { Ok(()) };
    let p = target()?;
    check()?;
    if let Some(name) = profile {
        if let Some(s) = dial(&p)? {
            profile_check(s, &name)?
        }
        check()?
    }
    if let Some(s) = dial(&p)? {
        return Ok((p, s));
    }
    check()?;
    log("INFO", 7, "starting the desktop app");
    let mut c = Command::new(launcher.with_file_name(if cfg!(windows) { "ownmcp-desktop.exe" } else { "ownmcp-desktop" }));
    c.arg("--background")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .env_remove("BUN_OPTIONS")
        .env_remove("BUN_BE_BUN");
    platform::detach(&mut c);
    c.spawn().map_err(|_| not_running())?;
    loop {
        check()?;
        if let Some(s) = dial(&p)? {
            return Ok((p, s));
        }
        thread::sleep(Duration::from_millis(100))
    }
}
fn run() -> R<()> {
    let exe = env::current_exe().map_err(|e| (75, format!("OwnMCP cannot find its own executable: {e}")))?;
    let engine = ownmcp_launcher::engine_beside(&exe).map_err(|e| (75, format!("OwnMCP cannot resolve {}: {e}", exe.display())))?;
    if !engine.is_file() {
        return Err((75, format!("OwnMCP is incomplete: {} is missing. Install OwnMCP again.", engine.display())));
    }
    let profile = parse()?;
    let pref = profile.as_ref().map(|s| format!("ownmcp mcp {s}\n")).unwrap_or_else(|| "ownmcp mcp\n".into());
    let (tx, rx) = mpsc::channel();
    let deadline = Instant::now() + Duration::from_secs(10);
    thread::spawn(move || {
        let _ = tx.send(reach(profile, engine, deadline));
    });
    let (p, mut s) = rx
        .recv_timeout(deadline.saturating_duration_since(Instant::now()))
        .map_err(|_| not_running())??;
    let mut w = s.try_clone().map_err(|e| unavailable(&p, e))?;
    thread::spawn(move || -> io::Result<()> {
        w.write_all(pref.as_bytes())?;
        io::copy(&mut io::stdin().lock(), &mut w)?;
        w.write_all(&[0])
    });
    let (output, input) = mpsc::sync_channel::<Vec<u8>>(1);
    let (ack, done) = mpsc::sync_channel(1);
    thread::spawn(move || {
        let mut writer = platform::stdout();
        for bytes in input {
            if ack.send(writer.write_all(&bytes)).is_err() {
                break;
            }
        }
    });
    let mut buf = [0; 65536];
    loop {
        let n = match s.read(&mut buf) {
            Ok(0) | Err(_) => return Err(unavailable(&p, "the engine closed the connection before the session ended")),
            Ok(n) => n,
        };
        let end = buf[..n].iter().position(|&b| b == 0);
        for piece in buf[..end.unwrap_or(n)].chunks(4096) {
            output.send(piece.to_vec()).map_err(|_| unread())?;
            done.recv_timeout(Duration::from_secs(60)).map_err(|_| unread())?.map_err(|_| unread())?
        }
        if end.is_some() {
            return Ok(());
        }
    }
}
fn main() {
    let result = run();
    let code = match result {
        Ok(()) => 0,
        Err((c, s)) => {
            if [0, 2, 75].contains(&c) {
                eprintln!("{s}")
            } else {
                log("ERROR", 1, &s)
            }
            c
        }
    };
    std::process::exit(code)
}
