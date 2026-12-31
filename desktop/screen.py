import json, pathlib, socket, subprocess, sys, time

class Screen:
    def __init__(self, path):
        end = time.monotonic() + 30
        while True:
            try:
                self.link = socket.socket(socket.AF_UNIX)
                self.link.connect(path)
                break
            except OSError:
                if time.monotonic() > end:
                    raise
                time.sleep(0.2)
        self.lines = self.link.makefile("r")
        self.lines.readline()
        self.ask("qmp_capabilities")

    def ask(self, name, **words):
        self.link.sendall(json.dumps({"execute": name, "arguments": words}).encode() + b"\n")
        while True:
            answer = json.loads(self.lines.readline())
            if "error" in answer:
                raise RuntimeError(answer["error"])
            if "return" in answer:
                return answer["return"]

    def picture(self, name):
        raw = pathlib.Path(name).resolve().with_suffix(".ppm")
        self.ask("screendump", filename=str(raw))
        subprocess.run(["convert", str(raw), "-resize", "1280x", str(raw.with_suffix(".png"))], check=True)
        raw.unlink()

    def press(self, *keys):
        self.ask("send-key", keys=[{"type": "qcode", "data": key} for key in keys])
        time.sleep(0.08)

    def type(self, text):
        for letter in text:
            self.press(*{"\n": ["ret"], " ": ["spc"], "-": ["minus"], ".": ["dot"], "/": ["slash"]}.get(letter, ["shift", letter.lower()] if letter.isupper() else [letter]))

if __name__ == "__main__":
    folder = pathlib.Path(sys.argv[2])
    folder.mkdir(exist_ok=True)
    screen = Screen(sys.argv[1])
    began = time.monotonic()
    while True:
        try:
            screen.picture(folder / f"{int(time.monotonic() - began):04d}")
        except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError) as error:
            print("pictures end:", repr(error))
            break
        time.sleep(float(sys.argv[3]))
