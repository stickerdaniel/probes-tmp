import json, subprocess, sys
import gi
gi.require_version("Atspi", "2.0")
from gi.repository import Atspi

def walk(node, depth=0):
    if node is None or depth > 60:
        return
    yield node
    for at in range(node.get_child_count()):
        try:
            yield from walk(node.get_child_at_index(at), depth + 1)
        except Exception as error:
            print("lost a child:", error, file=sys.stderr)

def words(node):
    name = node.get_name() or ""
    try:
        text = node.get_text_iface()
        own = Atspi.Text.get_text(text, 0, -1).replace("\ufffc", "").strip() if text else ""
    except Exception:
        own = ""
    return name if name.strip() else own

def rows():
    root = Atspi.get_desktop(0)
    names = []
    for at in range(root.get_child_count()):
        app = root.get_child_at_index(at)
        if app is None:
            continue
        names.append(app.get_name())
        if "chrome" in (app.get_name() or "").lower():
            continue
        for node in walk(app):
            text = words(node)
            if not text or not node.get_state_set().contains(Atspi.StateType.SHOWING):
                continue
            box = node.get_extents(Atspi.CoordType.SCREEN)
            yield node, {"role": node.get_role_name(), "text": text, "box": [box.x, box.y, box.width, box.height]}
    print("applications:", names, file=sys.stderr)

if sys.argv[1] == "read":
    for _, row in rows():
        print(json.dumps(row, ensure_ascii=False))
elif sys.argv[1] == "press":
    for node, row in rows():
        if ("button" in row["role"] or row["role"] == "link") and row["text"] == sys.argv[2]:
            x, y, width, height = row["box"]
            subprocess.run(["xdotool", "search", "--onlyvisible", "--name", "^OwnMCP$", "windowraise", "sleep", "0.3"], check=False)
            subprocess.run(["xdotool", "mousemove", str(x + width // 2), str(y + height // 2), "sleep", "0.2", "click", "1"], check=True)
            print("pressed", json.dumps(row, ensure_ascii=False))
            break
    else:
        sys.exit(f"no button or link {sys.argv[2]}")
elif sys.argv[1] == "picture":
    subprocess.run(["import", "-window", "root", sys.argv[2]], check=True)
