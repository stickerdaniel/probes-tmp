using System; using System.Collections.Generic; using System.IO; using System.Runtime.InteropServices; using System.Text; using Microsoft.Win32.SafeHandles;
public static class Disk {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern SafeFileHandle CreateFileW(string n, uint a, uint s, IntPtr p, uint c, uint f, IntPtr t);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool DeviceIoControl(SafeFileHandle h, uint c, byte[] i, int il, byte[] o, int ol, out int r, IntPtr x);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool ReadFile(SafeFileHandle h, byte[] b, int n, out int r, IntPtr x);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetFilePointerEx(SafeFileHandle h, long d, out long p, uint m);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool GetFileSizeEx(SafeFileHandle h, out long s);
  [DllImport("advapi32.dll")] public static extern int RegFlushKey(IntPtr k);
  const int Cluster = 4096;
  // The file's bytes as they are on the volume, read past the file cache. null: the data is inside the file record.
  public static byte[] Raw(string path) {
    long size; var runs = new List<long[]>();
    using (var h = CreateFileW(path, 0x80, 7, IntPtr.Zero, 3, 0, IntPtr.Zero)) {
      if (h.IsInvalid) throw new IOException(path + ": error " + Marshal.GetLastWin32Error());
      if (!GetFileSizeEx(h, out size)) throw new IOException("size " + Marshal.GetLastWin32Error());
      long start = 0;
      while (true) {
        var o = new byte[65536]; int r; bool ok = DeviceIoControl(h, 0x90073, BitConverter.GetBytes(start), 8, o, o.Length, out r, IntPtr.Zero); int e = Marshal.GetLastWin32Error();
        if (!ok && e == 38) return null;
        if (!ok && e != 234) throw new IOException(path + ": extents, error " + e);
        int n = BitConverter.ToInt32(o, 0); long v = BitConverter.ToInt64(o, 8);
        for (int i = 0; i < n; i++) { long next = BitConverter.ToInt64(o, 16 + 16 * i), lcn = BitConverter.ToInt64(o, 24 + 16 * i); runs.Add(new long[] { v, next, lcn }); v = next; }
        if (ok) break; start = v;
      }
    }
    var all = new byte[size];
    using (var d = CreateFileW(@"\\.\C:", 0x80000000, 7, IntPtr.Zero, 3, 0x20000000, IntPtr.Zero)) {
      if (d.IsInvalid) throw new IOException("volume: error " + Marshal.GetLastWin32Error());
      foreach (var run in runs) {
        if (run[2] < 0) continue;
        long at = run[0] * Cluster, end = Math.Min(run[1] * Cluster, size), p; if (at >= end) continue;
        SetFilePointerEx(d, run[2] * Cluster, out p, 0);
        var b = new byte[1 << 20];
        while (at < end) {
          int want = (int)Math.Min(b.Length, (end - at + Cluster - 1) / Cluster * Cluster), got;
          if (!ReadFile(d, b, want, out got, IntPtr.Zero) || got == 0) throw new IOException("read: error " + Marshal.GetLastWin32Error());
          Array.Copy(b, 0, all, at, Math.Min(got, end - at)); at += got;
        }
      }
    }
    return all;
  }
  public static int Count(byte[] all, byte[] what) {
    int n = 0; for (int i = 0; i + what.Length <= all.Length; i++) { int k = 0; while (k < what.Length && all[i + k] == what[k]) k++; if (k == what.Length) { n++; i += k - 1; } } return n;
  }
  public static string Hive(string stem, string[] marks) {
    var s = new StringBuilder();
    foreach (var end in new[] { "", ".LOG1", ".LOG2" }) {
      byte[] all; try { all = Raw(stem + end); } catch (IOException e) { s.Append(end + " " + e.Message + "; "); continue; }
      if (all == null) { s.Append("[" + end + " resident] "); continue; }
      foreach (var m in marks) { bool ascii = m.StartsWith("ascii:"); s.Append(Count(all, ascii ? Encoding.ASCII.GetBytes(m.Substring(6)) : Encoding.Unicode.GetBytes(m)) + " "); }
      s.Append("| ");
    }
    return s.ToString().TrimEnd('|', ' ');
  }
  public static string Same(string path) {
    if (!File.Exists(path)) return "missing";
    var raw = Raw(path); if (raw == null) return "in the file record";
    byte[] now; using (var f = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete)) { now = new byte[f.Length]; int at = 0; while (at < now.Length) at += f.Read(now, at, now.Length - at); }
    bool zero = true, same = raw.Length == now.Length; for (int i = 0; i < raw.Length; i++) { if (raw[i] != 0) zero = false; if (same && raw[i] != now[i]) same = false; }
    return same ? "written" : zero ? "ZEROS ON DISK" : "DIFFERS ON DISK";
  }
}
