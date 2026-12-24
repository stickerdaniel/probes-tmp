import gi
gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import GLib, Gtk, WebKit2
window = Gtk.Window()
view = WebKit2.WebView()
window.add(view)
view.connect("load-changed", lambda _, event: print("event", event.value_nick, flush=True))
view.load_html("<h1>Hello</h1><button>Press</button>", None)
window.show_all()
GLib.timeout_add_seconds(6, Gtk.main_quit)
Gtk.main()
print("ended well", flush=True)
