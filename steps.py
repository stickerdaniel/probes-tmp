import hashlib, http.server, json, os, pathlib, shutil, statistics, subprocess, sys, threading, time, urllib.request
here = pathlib.Path(__file__).parent; work = pathlib.Path(os.environ['RUNNER_TEMP']) / 'steps'; work.mkdir(exist_ok=True)
runs = int(sys.argv[1]); OLD, NEW = '0.5.0', '0.5.1'
source = (here / 'install.ps1').read_text(encoding='utf-8')
def mark(anchor, name, before=False):
    global source
    assert source.count(anchor) == 1, (name, source.count(anchor))
    source = source.replace(anchor, f"M '{name}'\n{anchor}" if before else f"{anchor}\nM '{name}'")
source = source.replace("& {\n", "& {\n  $marks = [Collections.ArrayList]::new(); $born = [Diagnostics.Process]::GetCurrentProcess().StartTime\n  function M($n) { [void]$marks.Add($n + \"`t\" + ([DateTime]::Now - $born).TotalMilliseconds.ToString([Globalization.CultureInfo]::InvariantCulture)) }\n  M 'PowerShell start'\n", 1)
mark("  $lock = Open-InstallLock (Join-Path $dir '.sosie.lock')", 'functions, folder and lock')
mark("    $hasCache = Test-RegularFile $cache", 'regular file check')
mark("    $name = \"sosie-$version-win32-x64\"", 'latest version lookup', True)
mark("    Invoke-WebRequest -UseBasicParsing -Uri \"$base/SHA256SUMS\" -OutFile $sums", 'Invoke-WebRequest SHA256SUMS')
mark("    $want = $Matches[1]", 'read SHA256SUMS')
mark("    if ($hasCache) { [IO.File]::Copy($cache, $snapshot) }", 'copy the cached archive')
mark("    $download = -not $hasCache -or (Get-Sha256 $snapshot) -ne $want", 'SHA-256 of the cached archive')
mark("      Invoke-WebRequest -UseBasicParsing -Uri \"$base/$archive\" -OutFile $snapshot", 'Invoke-WebRequest archive')
mark("      $got = Get-Sha256 $snapshot", 'SHA-256 of the downloaded archive')
mark("    Add-Type -AssemblyName System.IO.Compression.FileSystem", 'Add-Type')
mark("    $reuse = $hasExe -and (Get-Sha256 $installed) -eq (Get-Sha256 $exe)", 'extract sosie.exe', True)
mark("    $reuse = $hasExe -and (Get-Sha256 $installed) -eq (Get-Sha256 $exe)", 'SHA-256 of both programs')
mark("    $output = @(& $candidate --version)", 'first start of sosie.exe')
mark("    try { [IO.File]::Delete((Join-Path $dir '.sosie.old.exe')) } catch {}", 'publish')
mark("  if ($reuse) { Write-Host \"sosie install: verified $installed\" }", 'Remove-Item and unlock', True)
mark("  if ($NoPath) { return }", 'Write-Host and Write-Output', True)
source = source.replace("M 'Write-Host and Write-Output'\n", "M 'Write-Host and Write-Output'\n[IO.File]::WriteAllLines($env:SOSIE_MARKS, [string[]]$marks.ToArray())\n")
script = work / 'install.ps1'; script.write_text(source, encoding='utf-8')
assets = {}
for v in (OLD, NEW):
    for f in (f'sosie-{v}-win32-x64.zip', 'SHA256SUMS'):
        assets[f'/releases/download/v{v}/{f}'] = urllib.request.urlopen(f'https://github.com/stickerdaniel/sosie/releases/download/v{v}/{f}').read()
release = NEW
class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path == '/releases/latest':
            self.send_response(302); self.send_header('Location', f'{base}/tag/v{release}'); self.end_headers(); return
        blob = assets[self.path]; self.send_response(200); self.send_header('Content-Length', str(len(blob))); self.end_headers(); self.wfile.write(blob)
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Handler); base = f'http://127.0.0.1:{server.server_port}/releases'
threading.Thread(target=server.serve_forever, daemon=True).start()
system = pathlib.Path(os.environ['SystemRoot']) / 'System32'; home = system / 'WindowsPowerShell/v1.0'; ps5 = str(home / 'powershell.exe')
update = dict(SystemRoot=os.environ['SystemRoot'], WINDIR=os.environ['SystemRoot'], PATH=str(system), PSModulePath=str(home / 'Modules'), PROCESSOR_ARCHITECTURE='AMD64', PATHEXT='.EXE')
def tried(env): return dict(env, TEMP=str(work), TMP=str(work))
shells = {
    'sosie update': (ps5, tried(dict(update, PSModuleAnalysisCachePath='NUL'))),
    'sosie update with a module cache': (ps5, tried(dict(update, PSModuleAnalysisCachePath=str(work / 'module-cache')))),
    'Windows PowerShell of a user': (ps5, dict(os.environ)),
    'PowerShell 7 of a user': (shutil.which('pwsh'), dict(os.environ)),
}
def install(shell, folder, version=None, hosted=False):
    exe, env = shells[shell]
    marks = work / 'marks.txt'; marks.unlink(missing_ok=True)
    env = dict(env, SOSIE_INSTALL_DIR=str(folder), SOSIE_MARKS=str(marks))
    if not hosted: env['SOSIE_RELEASES_URL'] = base
    if version: env['SOSIE_VERSION'] = version
    t = time.perf_counter()
    r = subprocess.run([exe, '-NoLogo', '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', str(script), '-NoPath'], env=env, cwd=work, capture_output=True, text=True, timeout=300)
    wall = (time.perf_counter() - t) * 1000
    assert r.returncode == 0, (shell, r.stdout, r.stderr)
    rows = [l.split('\t') for l in marks.read_text().splitlines()]; last = 0; spans = []
    for name, at in rows: spans.append((name, float(at) - last)); last = float(at)
    return {'wall': wall, 'spans': spans + [('exit', wall - last)]}
results = {}
for shell in shells:
    for i in range(runs + 1):
        folder = work / f'bin-{len(results)}-{i}'
        for state, version in (('first install', OLD), ('new release', NEW), ('same release', NEW)):
            got = install(shell, folder, version)
            if i: results.setdefault(f'{shell}: {state}', []).append(got)
        shutil.rmtree(folder)
    folder = work / 'hosted'; got = install(shell, folder, hosted=True); results[f'{shell}: first install from github.com, n=1'] = [got]; shutil.rmtree(folder)
json.dump(results, open('steps.json', 'w'))
out = []
states = list(dict.fromkeys(k.split(': ')[1] for k in results))
for state in states:
    cols = [k for k in results if k.endswith(': ' + state)]
    names = list(dict.fromkeys(n for k in cols for r in results[k] for n, _ in r['spans']))
    out += [f'\n### {state}, p50 in ms', '| Step | ' + ' | '.join(c.split(': ')[0] for c in cols) + ' |', '| --- |' + ' ---: |' * len(cols)]
    cell = lambda k, n: (lambda v: f'{statistics.median(v):,.0f}' if v else '')([ms for r in results[k] for m, ms in r['spans'] if m == n])
    out += ['| ' + n + ' | ' + ' | '.join(cell(k, n) for k in cols) + ' |' for n in names]
    out.append('| **whole run** | ' + ' | '.join(f"{statistics.median([r['wall'] for r in results[k]]):,.0f} ({min(r['wall'] for r in results[k]):,.0f} to {max(r['wall'] for r in results[k]):,.0f})" for k in cols) + ' |')
text = '\n'.join(out); print(text)
open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8').write(text)
