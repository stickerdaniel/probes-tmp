import pathlib
import socket
import threading
import time

SILENT = pathlib.Path("silent")


def pump(source, target):
    while True:
        try:
            read = source.recv(65536)
        except OSError:
            read = b""
        while SILENT.exists():
            time.sleep(0.05)
        try:
            if not read:
                return target.close()
            target.sendall(read)
        except OSError:
            return


server = socket.create_server(("127.0.0.1", 4445))
while True:
    near, _ = server.accept()
    while SILENT.exists():
        time.sleep(0.05)
    far = socket.create_connection(("127.0.0.1", 445))
    for pair in ((near, far), (far, near)):
        threading.Thread(target=pump, args=pair, daemon=True).start()
