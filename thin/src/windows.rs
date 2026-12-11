use windows_sys::Win32::Foundation::{CloseHandle, HANDLE, LocalFree};
use windows_sys::Win32::Security::Authorization::{ConvertSidToStringSidW, GetSecurityInfo, SE_FILE_OBJECT};
use windows_sys::Win32::Security::{GetTokenInformation, OWNER_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR, PSID, TOKEN_QUERY, TOKEN_USER, TokenUser};
use windows_sys::Win32::System::Pipes::GetNamedPipeServerProcessId;
use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcess, OpenProcessToken, PROCESS_QUERY_LIMITED_INFORMATION};

struct Handle(HANDLE);

impl Drop for Handle {
    fn drop(&mut self) {
        unsafe { CloseHandle(self.0) };
    }
}

fn text_of(sid: PSID) -> Option<String> {
    let mut text = std::ptr::null_mut();
    if unsafe { ConvertSidToStringSidW(sid, &mut text) } == 0 {
        return None;
    }
    let length = (0..).take_while(|&index| unsafe { *text.add(index) } != 0).count();
    let sid = String::from_utf16(unsafe { std::slice::from_raw_parts(text, length) }).ok();
    unsafe { LocalFree(text.cast()) };
    sid
}

fn user_of(process: HANDLE) -> Option<String> {
    let mut token = std::ptr::null_mut();
    if unsafe { OpenProcessToken(process, TOKEN_QUERY, &mut token) } == 0 {
        return None;
    }
    let token = Handle(token);
    let mut buffer = [0u64; 64];
    let mut needed = 0;
    let size = std::mem::size_of_val(&buffer) as u32;
    if unsafe { GetTokenInformation(token.0, TokenUser, buffer.as_mut_ptr().cast(), size, &mut needed) } == 0 {
        return None;
    }
    text_of(unsafe { (*buffer.as_ptr().cast::<TOKEN_USER>()).User.Sid })
}

pub fn current_user() -> Option<String> {
    user_of(unsafe { GetCurrentProcess() })
}

fn server_of(pipe: HANDLE) -> Option<String> {
    let mut pid = 0;
    if unsafe { GetNamedPipeServerProcessId(pipe, &mut pid) } == 0 {
        return None;
    }
    let process = unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid) };
    if process.is_null() {
        return None;
    }
    let process = Handle(process);
    user_of(process.0)
}

fn owner_of(pipe: HANDLE) -> Option<String> {
    let mut owner: PSID = std::ptr::null_mut();
    let mut descriptor: PSECURITY_DESCRIPTOR = std::ptr::null_mut();
    let none = std::ptr::null_mut();
    if unsafe {
        GetSecurityInfo(
            pipe,
            SE_FILE_OBJECT,
            OWNER_SECURITY_INFORMATION,
            &mut owner,
            none,
            none.cast(),
            none.cast(),
            &mut descriptor,
        )
    } != 0
    {
        return None;
    }
    let sid = text_of(owner);
    unsafe { LocalFree(descriptor) };
    sid
}

use super::*;
use std::os::windows::{ffi::OsStrExt, process::CommandExt};
use std::sync::Arc;
use windows_sys::Win32::{
    Foundation::{ERROR_IO_PENDING, GENERIC_READ, GENERIC_WRITE, INVALID_HANDLE_VALUE},
    Storage::FileSystem::{CreateFileW, FILE_FLAG_OVERLAPPED, OPEN_EXISTING, ReadFile, SECURITY_IDENTIFICATION, SECURITY_SQOS_PRESENT, WriteFile},
    System::{
        Console::{GetStdHandle, STD_OUTPUT_HANDLE},
        IO::{GetOverlappedResult, OVERLAPPED},
        Pipes::{PIPE_NOWAIT, SetNamedPipeHandleState},
        Threading::{CREATE_NEW_PROCESS_GROUP, CreateEventW, DETACHED_PROCESS},
    },
};
unsafe impl Send for Handle {}
unsafe impl Sync for Handle {}
#[derive(Clone)]
pub struct Stream(Arc<Handle>);
impl Stream {
    pub fn try_clone(&self) -> io::Result<Self> {
        Ok(self.clone())
    }
    fn transfer(&self, ptr: *mut u8, len: usize, write: bool) -> io::Result<usize> {
        let h = self.0.0;
        let event = Handle(unsafe { CreateEventW(std::ptr::null(), 1, 0, std::ptr::null()) });
        if event.0.is_null() {
            return Err(io::Error::last_os_error());
        }
        let mut ov: OVERLAPPED = unsafe { std::mem::zeroed() };
        ov.hEvent = event.0;
        let len = len.min(u32::MAX as usize) as u32;
        let result = unsafe {
            if write {
                WriteFile(h, ptr, len, std::ptr::null_mut(), &mut ov)
            } else {
                ReadFile(h, ptr, len, std::ptr::null_mut(), &mut ov)
            }
        };
        if result == 0 {
            let e = io::Error::last_os_error();
            if e.raw_os_error() != Some(ERROR_IO_PENDING as i32) {
                return Err(e);
            }
        }
        let mut n = 0;
        if unsafe { GetOverlappedResult(h, &ov, &mut n, 1) } == 0 {
            Err(io::Error::last_os_error())
        } else {
            Ok(n as usize)
        }
    }
}
impl Read for Stream {
    fn read(&mut self, b: &mut [u8]) -> io::Result<usize> {
        self.transfer(b.as_mut_ptr(), b.len(), false)
    }
}
impl Write for Stream {
    fn write(&mut self, b: &[u8]) -> io::Result<usize> {
        self.transfer(b.as_ptr().cast_mut(), b.len(), true)
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}
pub fn target() -> R<PathBuf> {
    let s = current_user().ok_or_else(|| unavailable(Path::new("the pipe of the current user"), "the security identifier of the user is unreadable"))?;
    Ok(PathBuf::from(format!(r"\\.\pipe\dev.ownmcp.desktop-{s}")))
}
pub fn dial(p: &Path) -> R<Option<Stream>> {
    let w: Vec<u16> = p.as_os_str().encode_wide().chain([0]).collect();
    let end = Instant::now() + Duration::from_secs(2);
    let name = p.to_string_lossy();
    let sid = name.strip_prefix(r"\\.\pipe\dev.ownmcp.desktop-").unwrap();
    let foreign = || (6, format!("EndpointForeign: A process of another user serves {}.", p.display()));
    loop {
        let h = unsafe {
            CreateFileW(
                w.as_ptr(),
                GENERIC_READ | GENERIC_WRITE,
                0,
                std::ptr::null(),
                OPEN_EXISTING,
                FILE_FLAG_OVERLAPPED | SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION,
                std::ptr::null_mut(),
            )
        };
        if h != INVALID_HANDLE_VALUE {
            let owned = Handle(h);
            return if server_of(h).as_deref() == Some(sid) && owner_of(h).as_deref() == Some(sid) {
                Ok(Some(Stream(Arc::new(owned))))
            } else {
                Err(foreign())
            };
        }
        let err = io::Error::last_os_error().raw_os_error().unwrap_or(-1);
        match err {
            2 => return Ok(None),
            5 => return Err(foreign()),
            231 if Instant::now() + Duration::from_millis(20) <= end => {
                thread::sleep(Duration::from_millis(20));
                if Instant::now() <= end {
                    continue;
                }
            }
            _ => (),
        }
        return Err(unavailable(p, format!("CreateFileW failed with error {err}")));
    }
}
pub struct Output {
    pipe: bool,
}
pub fn stdout() -> Output {
    let h = unsafe { GetStdHandle(STD_OUTPUT_HANDLE) };
    Output {
        pipe: unsafe { SetNamedPipeHandleState(h, &PIPE_NOWAIT, std::ptr::null(), std::ptr::null()) } != 0,
    }
}
impl Write for Output {
    fn write(&mut self, b: &[u8]) -> io::Result<usize> {
        if !self.pipe {
            let mut w = io::stdout().lock();
            w.write_all(b)?;
            w.flush()?;
            return Ok(b.len());
        }
        let h = unsafe { GetStdHandle(STD_OUTPUT_HANDLE) };
        let mut off = 0;
        while off < b.len() {
            let mut n = 0;
            if unsafe { WriteFile(h, b[off..].as_ptr(), (b.len() - off) as u32, &mut n, std::ptr::null_mut()) } == 0 {
                return Err(io::Error::last_os_error());
            }
            off += n as usize;
            if off < b.len() {
                thread::sleep(Duration::from_millis(5))
            }
        }
        Ok(b.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        Ok(())
    }
}
pub fn detach(c: &mut Command) {
    c.creation_flags(DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP);
}
