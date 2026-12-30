import os

import dbus
import dbus.service
from dbus.mainloop.glib import DBusGMainLoop
from gi.repository import GLib

DBusGMainLoop(set_as_default=True)
bus = dbus.bus.BusConnection("unix:path=/run/dbus/system_bus_socket")
name = dbus.service.BusName("org.freedesktop.login1", bus)
USER = "org.freedesktop.login1.User"


class Manager(dbus.service.Object):
    @dbus.service.method("org.freedesktop.login1.Manager", in_signature="u", out_signature="o")
    def GetUser(self, uid):
        return dbus.ObjectPath(f"/org/freedesktop/login1/user/_{uid}")


class User(dbus.service.Object):
    @dbus.service.method(dbus.PROPERTIES_IFACE, in_signature="ss", out_signature="v")
    def Get(self, _face, _name):
        return f"/run/user/{os.getuid()}"


manager = Manager(bus, "/org/freedesktop/login1")
user = User(bus, f"/org/freedesktop/login1/user/_{os.getuid()}")
print("ready", flush=True)
GLib.MainLoop().run()
