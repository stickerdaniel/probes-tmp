import sys

import gi

gi.require_version("Gtk", "3.0")
from gi.repository import Gio, GLib, Gtk

name, mode = sys.argv[1], sys.argv[2]
window = Gtk.Window(title=name)
window.add(Gtk.Entry())
window.connect("delete-event", lambda *_: True)
if mode == "person":
    window.maximize()
    window.show_all()
    Gtk.main()
    sys.exit()

window.set_default_size(500, 300)
window.get_child().show()
bus = Gio.bus_get_sync(Gio.BusType.SESSION)
tokens = {}


def heard(_bus, _sender, _path, _face, signal, body):
    number, value = body.unpack()
    print(f"signal {signal} {number} {value}", flush=True)
    if signal == "ActivationToken":
        tokens[number] = value
    if signal != "ActionInvoked":
        return
    window.show()
    if mode == "token":
        window.set_startup_id(tokens.pop(number))
    window.present_with_time(0)


bus.signal_subscribe("org.freedesktop.Notifications", "org.freedesktop.Notifications", None, "/org/freedesktop/Notifications", None, Gio.DBusSignalFlags.NONE, heard)


def order(source, _condition):
    line = source.readline().strip()
    if line == "show":
        window.present_with_time(0)
    if line == "hide":
        window.hide()
    if line == "tell":
        body = GLib.Variant("(susssasa{sv}i)", (name, 0, "", f"Press {name}", "text", ["default", "Open"], {}, -1))
        bus.call_sync("org.freedesktop.Notifications", "/org/freedesktop/Notifications", "org.freedesktop.Notifications", "Notify", body, None, 0, -1, None)
    return bool(line)


GLib.io_add_watch(sys.stdin, GLib.IO_IN, order)
Gtk.main()
