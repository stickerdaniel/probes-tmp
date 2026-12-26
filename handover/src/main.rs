mod claude;

use std::os::windows::fs::OpenOptionsExt;
use std::os::windows::io::{AsRawHandle, AsRawSocket};
use windows_sys::Win32::Foundation::{HANDLE_FLAG_INHERIT, SetHandleInformation};

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let folders = claude::Folders { engine: (&args[2]).into(), local: (&args[3]).into() };
    let held = std::fs::OpenOptions::new().write(true).create(true).share_mode(0).open(&args[4]).expect("the held file");
    let port = std::net::TcpListener::bind("127.0.0.1:47811").expect("the held port");
    let shared = unsafe {
        SetHandleInformation(held.as_raw_handle(), HANDLE_FLAG_INHERIT, HANDLE_FLAG_INHERIT) != 0
            && SetHandleInformation(port.as_raw_socket() as _, HANDLE_FLAG_INHERIT, HANDLE_FLAG_INHERIT) != 0
    };
    let done = if args[1] == "open" { claude::open(&folders) } else { claude::show(&folders) };
    println!("RESULT {} answered {done}, file and port inheritable {shared}", args[1]);
}
