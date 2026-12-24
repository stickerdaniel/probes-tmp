import sys

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import GLib, Gtk, WebKit2

url, *files = sys.argv[1:]
manager = WebKit2.UserContentManager()
for file in files:
    with open(file, encoding="utf-8") as source:
        manager.add_script(WebKit2.UserScript.new(source.read(), WebKit2.UserContentInjectedFrames.TOP_FRAME, WebKit2.UserScriptInjectionTime.START, None, None))
view = WebKit2.WebView.new_with_user_content_manager(manager)
window = Gtk.Window()
window.set_default_size(1120, 720)
window.add(view)
version = ".".join(str(part()) for part in (WebKit2.get_major_version, WebKit2.get_minor_version, WebKit2.get_micro_version))


def end(text):
    print(f"WebKitGTK {version} {text}", flush=True)
    Gtk.main_quit()


def titled(*_):
    title = view.get_title() or ""
    if title.startswith("STEPS "):
        end(title)


view.connect("notify::title", titled)
view.connect("web-process-terminated", lambda _, reason: end(f"web process ended: {reason}"))
GLib.timeout_add_seconds(300, lambda: end(f"no answer after 300 s, title {view.get_title()}"))
window.show_all()
view.load_uri(url)
Gtk.main()
