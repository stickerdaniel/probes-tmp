use super::*;
use std::{
    ffi::CString,
    fs,
    os::fd::{BorrowedFd, OwnedFd},
    os::unix::{
        ffi::OsStrExt,
        fs::{FileTypeExt, MetadataExt},
        net::UnixStream,
        process::CommandExt,
    },
};
pub type Stream = UnixStream;
fn refuse(p: &Path, s: impl std::fmt::Display) -> ErrMsg {
    (5, format!("EndpointUnsafe: {} {s}. The engine changes nothing there.", p.display()))
}
fn stat(p: &Path) -> R<Option<fs::Metadata>> {
    match fs::symlink_metadata(p) {
        Ok(s) => Ok(Some(s)),
        Err(e) if e.kind() == io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(unavailable(p, e)),
    }
}
fn owned(p: &Path, m: fs::Metadata, dir: bool) -> R<()> {
    let mode = m.mode() & 0o777;
    let expected = if dir { 0o700 } else { 0o600 };
    if if dir { !m.is_dir() } else { !m.file_type().is_socket() } {
        return Err(refuse(p, if dir { "is not a directory" } else { "is not a socket" }));
    }
    if m.uid() != unsafe { libc::getuid() } {
        return Err(refuse(p, "belongs to another user"));
    }
    if mode != expected {
        return Err(refuse(p, format!("has mode {mode:03o}, not {expected:03o}")));
    }
    Ok(())
}
#[cfg(target_os = "linux")]
pub fn target() -> R<PathBuf> {
    unsafe extern "C" {
        fn login_path(out: *mut libc::c_char, n: usize) -> i32;
    }
    let mut buf = [0u8; 8192];
    let ok = unsafe { login_path(buf.as_mut_ptr().cast(), buf.len()) };
    let raw = std::ffi::CStr::from_bytes_until_nul(&buf).unwrap();
    if ok == 0 {
        return Err(unavailable(
            Path::new(&format!("the runtime directory of user {}", unsafe { libc::getuid() })),
            raw.to_string_lossy(),
        ));
    }
    let p = Path::new(std::ffi::OsStr::from_bytes(raw.to_bytes()));
    if !p.is_absolute() {
        return Err(refuse(p, "is not an absolute path"));
    }
    owned(p, stat(p)?.ok_or_else(|| refuse(p, "does not exist"))?, true)?;
    let mut fs = std::mem::MaybeUninit::uninit();
    if unsafe { libc::statfs(CString::new(p.as_os_str().as_bytes()).unwrap().as_ptr(), fs.as_mut_ptr()) } != 0 {
        return Err(refuse(p, format!("cannot be examined (statfs failed with {})", io::Error::last_os_error())));
    }
    let typ = unsafe { fs.assume_init() }.f_type;
    if typ != 0x01021994 {
        return Err(refuse(p, format!("lies on a file system of type 0x{typ:x}, not on a tmpfs")));
    }
    Ok(p.join("dev.ownmcp.desktop/engine.sock"))
}
#[cfg(target_os = "macos")]
pub fn target() -> R<PathBuf> {
    Ok(env::home_dir()
        .ok_or_else(|| (7, "home directory unavailable".into()))?
        .join("Library/Application Support/dev.ownmcp.desktop/engine.sock"))
}
pub fn dial(p: &Path) -> R<Option<Stream>> {
    let max = if cfg!(target_os = "macos") { 103 } else { 107 };
    let n = p.as_os_str().as_bytes().len();
    if n > max {
        return Err(unavailable(p, format!("the socket path has {n} bytes, over the limit of {max}")));
    }
    let d = p.parent().unwrap();
    let Some(m) = stat(d)? else { return Ok(None) };
    owned(d, m, true)?;
    let Some(m) = stat(p)? else { return Ok(None) };
    owned(p, m, false)?;
    match Stream::connect(p) {
        Ok(s) => Ok(Some(s)),
        Err(e) if matches!(e.raw_os_error(), Some(libc::ENOENT | libc::ECONNREFUSED)) => Ok(None),
        Err(e) => Err(unavailable(p, e)),
    }
}
pub fn detach(c: &mut Command) {
    unsafe {
        c.pre_exec(|| if libc::setsid() < 0 { Err(io::Error::last_os_error()) } else { Ok(()) });
    }
}
pub fn stdout() -> fs::File {
    let fd: OwnedFd = unsafe { BorrowedFd::borrow_raw(1) }.try_clone_to_owned().unwrap();
    fs::File::from(fd)
}
