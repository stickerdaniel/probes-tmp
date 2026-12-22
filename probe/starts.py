"""usage: starts.py <name>  lists each Chrome main process with a debugging pipe until /tmp/starts-stop exists, with the count of --noerrdialogs in its arguments"""
import collections, os, re, subprocess, sys, time
seen = {}
while not os.path.exists('/tmp/starts-stop'):
    for line in subprocess.run(['ps', '-axww', '-o', 'pid=,command='], capture_output=True, text=True).stdout.splitlines():
        if '--remote-debugging-pipe' not in line or ' --type=' in line: continue
        pid, command = line.split(None, 1)
        profile = re.search(r'--user-data-dir=(\S+)', command)
        seen[pid] = (command.split().count('--noerrdialogs'), profile and profile[1], '--restore-last-session' in command)
    time.sleep(0.03)
print('##', sys.argv[1])
print('RECORD starts', len(seen), 'by count of the flag', dict(collections.Counter(count for count, _, _ in seen.values())))
for pid, (count, profile, keeps) in seen.items(): print(pid, 'flag', count, 'keeps', keeps, profile)
