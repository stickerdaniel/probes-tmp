import signal, subprocess, sys, tempfile
import gi
from gi.repository import Gio, GLib
folder = tempfile.mkdtemp(prefix="a11y-")
daemon = subprocess.Popen(["dbus-daemon", "--config-file=/usr/share/defaults/at-spi2/accessibility.conf", "--nofork", "--print-address", "--address=unix:path=" + folder + "/bus"], stdout=subprocess.PIPE, text=True)
address = daemon.stdout.readline().strip()
interface = Gio.DBusNodeInfo.new_for_xml('<node><interface name="org.a11y.Bus"><method name="GetAddress"><arg direction="out" type="s"/></method></interface></node>').interfaces[0]
session = Gio.bus_get_sync(Gio.BusType.SESSION)
session.register_object("/org/a11y/bus", interface, lambda *call: call[-1].return_value(GLib.Variant("(s)", (address,))), None, None)
def own():
    session.call_sync("org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus", "RequestName", GLib.Variant("(su)", ("org.a11y.Bus", 0)), None, 0, -1)
    print("owned", flush=True)
    return True
def release():
    session.call_sync("org.freedesktop.DBus", "/org/freedesktop/DBus", "org.freedesktop.DBus", "ReleaseName", GLib.Variant("(s)", ("org.a11y.Bus",)), None, 0, -1)
    print("released", flush=True)
    return True
GLib.unix_signal_add(GLib.PRIORITY_DEFAULT, signal.SIGUSR1, release)
GLib.unix_signal_add(GLib.PRIORITY_DEFAULT, signal.SIGUSR2, own)
print("ADDRESS " + address, flush=True)
own()
GLib.MainLoop().run()
