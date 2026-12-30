import Gio from "gi://Gio";
import GLib from "gi://GLib";
import Shell from "gi://Shell";
import * as Main from "resource:///org/gnome/shell/ui/main.js";
import { Extension } from "resource:///org/gnome/shell/extensions/extension.js";

const face = `<node><interface name="probe.Look">
<method name="State"><arg type="s" direction="out"/></method>
<method name="Desktop"/>
<method name="Picture"><arg type="s" direction="in"/><arg type="b" direction="out"/></method>
</interface></node>`;

const box = (actor) => {
  const [x, y] = actor.get_transformed_position();
  const [width, height] = actor.get_transformed_size();
  return { x, y, width, height };
};

class Look {
  State() {
    const [x, y] = global.get_pointer();
    const banner = Main.messageTray._banner;
    const windows = global.display.sort_windows_by_stacking(global.get_window_actors().map((actor) => actor.meta_window));
    return JSON.stringify({
      overview: Main.overview.visible,
      pointer: { x, y },
      focus: global.display.focus_window?.get_title() ?? null,
      stack: windows.map((window) => window.get_title()),
      wayland: windows.map((window) => window.get_client_type() === 0),
      attention: windows.filter((window) => window.demands_attention).map((window) => window.get_title()),
      banner: banner ? { ...box(banner), title: banner.notification?.title ?? null, shown: Main.messageTray._notificationState } : null,
      tray: { busy: Main.messageTray._busy, blocked: Main.messageTray._bannerBlocked, state: Main.messageTray._notificationState, queue: Main.messageTray._notificationQueue.length, mode: Main.sessionMode.currentMode, shows: Main.messageTray.getSources().map((source) => source.policy.showBanners), acknowledged: Main.messageTray.getSources().flatMap((source) => source.notifications.map((notification) => notification.acknowledged)), monitor: Main.layoutManager.primaryMonitor?.inFullscreen ?? null },
      notifications: Main.messageTray.getSources().flatMap((source) => source.notifications.map((notification) => notification.title)),
    });
  }
  Desktop() {
    Main.overview.hide();
    for (const source of Main.messageTray.getSources()) source.destroy();
  }
  PictureAsync([path], invocation) {
    const stream = Gio.File.new_for_path(path).replace(null, false, Gio.FileCreateFlags.NONE, null);
    const shot = new Shell.Screenshot();
    shot.screenshot(true, stream, (_, result) => {
      let done = false;
      try {
        [done] = shot.screenshot_finish(result);
        stream.close(null);
      } catch (error) {
        logError(error);
      }
      invocation.return_value(new GLib.Variant("(b)", [done]));
    });
  }
}

export default class extends Extension {
  enable() {
    this.look = Gio.DBusExportedObject.wrapJSObject(face, new Look());
    this.look.export(Gio.DBus.session, "/probe/Look");
  }
  disable() {
    this.look?.unexport();
    this.look = null;
  }
}
