import json
from pathlib import Path
import platform
import re
import sys
from tempfile import NamedTemporaryFile

sys.dont_write_bytecode = True
from probe import checked, observe, relative, stand_in_cases

DIAGNOSTIC = re.compile(r"^(?:(.+)\((\d+),(\d+)\): )?(error|warning|suggestion|message) TS(\d+): (.*)$")
PLUGIN = {
    "name": "@effect/language-service",
    "diagnosticSeverity": {
        "floatingEffect": "error",
        "missingEffectContext": "error",
        "layerMergeAllWithDependencies": "error",
    },
}


def capture(root, args):
    return json.loads(checked(root, [sys.executable, str(Path(__file__).with_name("probe.py").resolve()), "--measure", *args]))


def diagnostics(root, output):
    found = []
    for line in output.splitlines():
        match = DIAGNOSTIC.fullmatch(line)
        if match:
            file, number, column, severity, code, message = match.groups()
            found.append({
                "file": relative(root, file) if file else None,
                "line": int(number) if number else None,
                "column": int(column) if column else None,
                "severity": severity, "code": int(code), "message": message,
            })
        elif line.startswith("  ") and found:
            found[-1]["message"] += "\n" + line.strip()
    return found


def file_list(root, command):
    result = capture(root, [*command, "--listFilesOnly"])
    paths = [Path(line) for line in result["stdout"].splitlines() if Path(line).is_absolute() and Path(line).is_file()]
    workspace = sorted(relative(root, str(path)) for path in paths if path.is_relative_to(root) and "node_modules" not in path.parts)
    return {
        "exit": result["exit"],
        "files": len(paths),
        "workspace": workspace,
        "bunOrNodeDeclarations": sum(bool(re.search(r"/(?:bun-types|@types/(?:bun|node))/", path.as_posix())) for path in paths),
        "stderr": result["stderr"],
        "diagnostics": diagnostics(root, result["stdout"] + result["stderr"]),
    }


def native_project(root, compiler, config, cases):
    config_path = root / config
    with NamedTemporaryFile(mode="w", encoding="utf-8", suffix=".json", dir=config_path.parent, delete=False) as overlay:
        json.dump({"extends": f"./{config_path.name}", "compilerOptions": {"plugins": [PLUGIN]}}, overlay)
    try:
        native = [*compiler, "--pretty", "false", "--project", overlay.name]
        stock = ["bun", "run", "typecheck", "--pretty", "false", "--project", config]
        rows = []
        for label, file, before, after, edit_line in [("clean", None, None, None, 0), *cases]:
            path = root / file if file else None
            original = path.read_bytes() if path else None
            line = None
            if path:
                source = original.decode().replace("\r\n", "\n")
                if source.count(before) != 1:
                    raise RuntimeError(f"{file} lacks a unique anchor for {label}")
                line = source[:source.index(before)].count("\n") + 1 + edit_line
            try:
                if path:
                    path.write_text(source.replace(before, after, 1), encoding="utf-8", newline="\n")
                runs = [capture(root, native) for _ in range(2)]
                for run in runs:
                    run["diagnostics"] = diagnostics(root, run["stdout"] + run["stderr"])
                rows.append({"case": label, "file": file, "line": line, "cold": runs[0], "warm": runs[1]})
            finally:
                if path:
                    path.write_bytes(original)
        return {"rows": rows, "nativeFiles": file_list(root, native), "stockFiles": file_list(root, stock)}
    finally:
        Path(overlay.name).unlink()


def native_probe(root, fixture, projects, boundary, destination):
    compiler = ["bun", str(fixture / "node_modules/@effect/tsgo/dist/effect-tsgo.cjs"), "tsc@7.0.2"]
    result = {
        "platform": platform.platform(),
        "architecture": platform.machine(),
        "bun": checked(root, ["bun", "--version"]),
        "node": checked(root, ["node", "--version"]),
        "nativeVersion": capture(root, [*compiler, "--version"]),
        "stockVersion": checked(root, ["bun", "run", "typecheck", "--version"]),
        "projects": {
            name: native_project(root, compiler, config, cases)
            for name, (config, cases) in projects.items()
        },
        "boundary": observe(root, boundary, "boundary"),
    }
    destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    root = Path.cwd().resolve()
    projects = {name: (f"{name}/tsconfig.json", cases) for name, cases in stand_in_cases().items()}
    native_probe(root, root, projects, ["bun", "tooling/boundaries.ts"], Path(sys.argv[1]))
