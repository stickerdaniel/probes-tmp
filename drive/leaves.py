import subprocess
import sys
import time

child = subprocess.Popen(sys.argv[2:], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, creationflags=int(sys.argv[1], 16))
print("helper", child.pid, flush=True)
time.sleep(600)
