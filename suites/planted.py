"""The list of planted faults, for plant.py, plant_copies.py and suite.py. `plant-faults` reads the same form.

Each old text stands exactly once in its file. In a file with Windows line ends, both texts get them too. A fourth text goes to the end of the test command, quoted as in a shell.
A list plants several changes as one fault:

  F = {
    'ends a day early': ('src/booking.ts', 'day <= last', 'day < last'),
    'forgets the guest': ('src/guest.ts', 'save(guest);', '', 'src/guest.test.ts -t "keeps the guest"'),
    'mixes up both ends': [('src/a.ts', 'from', 'to', 'src/a.test.ts'), ('src/b.ts', 'to', 'from')],
  }

The list is data. It is read and never run. Beside texts it can hold short names and a helper that returns a text: `t = lambda name: f'src/a.test.ts -t "{name}"'`.
An import, a loop or any other code is refused with its line.
Two older forms still work: more than four texts, each a word of the command, and FAULTS = [(name, file, old, new, words)], with the words quoted as in a shell.
"""

import ast
import collections
import pathlib
import re
import shlex

Fault = collections.namedtuple("Fault", "name changes words")


Helper = collections.namedtuple("Helper", "takes gives")


class Unfit(Exception):
    pass


def refused(node):
    return Unfit(f"line {node.lineno} is code, and a list of faults is data: {ast.unparse(node).splitlines()[0][:80]}")


def spread(nodes, names):
    for node in nodes:
        if isinstance(node, ast.Starred):
            yield from value(node.value, names)
        else:
            yield value(node, names)


def value(node, names):
    match node:
        case ast.Constant():
            return node.value
        case ast.Name() if node.id in names:
            return names[node.id]
        case ast.Tuple():
            return tuple(spread(node.elts, names))
        case ast.List():
            return list(spread(node.elts, names))
        case ast.Dict():
            found = {}
            for key, held in zip(node.keys, node.values):
                found |= value(held, names) if key is None else {value(key, names): value(held, names)}
            return found
        case ast.JoinedStr():
            return "".join(str(value(part.value, names)) if isinstance(part, ast.FormattedValue) else part.value for part in node.values)
        case ast.BinOp(op=ast.Add()):
            return value(node.left, names) + value(node.right, names)
        case ast.BinOp(op=ast.Mod()):
            return value(node.left, names) % value(node.right, names)
        case ast.Lambda():
            return Helper([each.arg for each in node.args.args], node.body)
        case ast.Call(func=ast.Name(id=name), keywords=[]) if isinstance(names.get(name), Helper) and len(node.args) == len(names[name].takes):
            return value(names[name].gives, names | dict(zip(names[name].takes, spread(node.args, names), strict=True)))
        case ast.Call(func=ast.Attribute(attr="replace"), keywords=[]):
            return str.replace(value(node.func.value, names), *spread(node.args, names))
    raise refused(node)


def bound(target, given):
    if isinstance(target, ast.Name):
        return {target.id: given}
    if isinstance(target, ast.Tuple) and len(target.elts) == len(given):
        return {name: held for each, one in zip(target.elts, given) for name, held in bound(each, one).items()}
    raise refused(target)


def held_in(text):
    names = {}
    for node in ast.parse(text).body:
        match node:
            case ast.Assign(targets=[ast.Name() | ast.Tuple() as target]):
                names |= bound(target, value(node.value, names))
            case ast.Assign(targets=[ast.Subscript(value=ast.Name(id=name), slice=key)]) if name in names:
                names[name][value(key, names)] = value(node.value, names)
            case ast.AugAssign(target=ast.Name(id=name), op=ast.Add()) if name in names:
                names[name] = names[name] + value(node.value, names)
            case ast.AugAssign(target=ast.Name(id=name), op=ast.BitOr()) if name in names:
                names[name] = names[name] | value(node.value, names)
            case ast.FunctionDef(body=[ast.Return(value=ast.expr() as gives)]):
                names[node.name] = Helper([each.arg for each in node.args.args], gives)
            case ast.Expr(value=ast.Constant()):
                pass
            case _:
                raise refused(node)
    return names


def words_of(texts):
    return shlex.split(texts[0]) if len(texts) == 1 else list(texts)


def read(path, only=()):
    try:
        scope = held_in(pathlib.Path(path).read_text(encoding="utf-8"))
    except Unfit as error:
        raise Unfit(f"{path}: {error}") from error
    except (SyntaxError, TypeError, ValueError, LookupError) as error:
        raise Unfit(f"{path} cannot be read: {error}") from error
    if isinstance(scope.get("F"), dict):
        given = [(name, [fault] if isinstance(fault[0], str) else fault) for name, fault in scope["F"].items()]
    elif "FAULTS" in scope:
        given = [(name, [(file, old, new, words)]) for name, file, old, new, words in scope["FAULTS"]]
    else:
        raise Unfit(f"{path} has no F = {{...}}")
    short = [name for name, changes in given if any(len(change) < 3 for change in changes)]
    if short:
        raise Unfit(f"A change is (file, old text, new text): {', '.join(short)}")
    outside = [str(file) for _, changes in given for file, *_ in changes if not isinstance(file, str) or "\\" in file or any(part in ("", ".", "..") for part in file.removeprefix("./").split("/"))]
    if outside:
        raise Unfit(f"These are no files of the checkout: {', '.join(dict.fromkeys(outside))}")
    names = [name for name, _ in given]
    unknown = [name for name in only if name not in names]
    if unknown:
        raise Unfit("\n  ".join([f"{path} has no fault {', '.join(map(repr, unknown))}. It has:", *names]))
    faults = []
    for name, changes in given:
        if not only or name in only:
            ends = dict.fromkeys(tuple(words_of(change[3:])) for change in changes if len(change) > 3)
            faults.append(Fault(name, [change[:3] for change in changes], tuple(word for end in ends for word in end)))
    if not faults:
        raise Unfit(f"{path} has no fault")
    return faults


def planted(root, changes):
    files = {}
    for file, old, new in changes:
        path = pathlib.Path(root, file)
        if path not in files:
            if not path.is_file():
                raise Unfit(f"{file} does not exist")
            files[path] = path.read_bytes()
        had, gets = (re.sub(b"\r?\n", b"\r\n", text.encode()) if b"\r\n" in files[path] else text.encode() for text in (old, new))
        count = files[path].count(had)
        if count != 1:
            raise Unfit(f"{file} has the old text {count} times: {old!r}")
        if old == new:
            raise Unfit(f"the old and the new text for {file} are the same: {old!r}")
        files[path] = files[path].replace(had, gets)
    return files


def fitting(root, faults):
    wrong = []
    for fault in faults:
        try:
            planted(root, fault.changes)
        except Unfit as error:
            wrong.append(f"  {fault.name}: {error}")
    if wrong:
        raise Unfit("\n".join([f"{len(wrong)} of {len(faults)} faults do not fit, nothing ran:", *wrong]))


class Plant:
    def __init__(self, root, fault):
        self.new = planted(root, fault.changes)

    def __enter__(self):
        self.old = {path: path.read_bytes() for path in self.new}
        for path, content in self.new.items():
            path.write_bytes(content)

    def __exit__(self, *_):
        for path, content in self.old.items():
            path.write_bytes(content)


def report(results):
    states = collections.Counter()
    for name, state, lines in results:
        states[state] += 1
        print(f"{state:7} {name}", *(f"        {line}" for line in lines), sep="\n", flush=True)
    total = states.total() - states["SKIPPED"]
    print(f"{states['caught']} of {total} found" + (f", {states['SKIPPED']} skipped on this system" if states["SKIPPED"] else ""))
    return 0 if 0 < states["caught"] == total else 1
