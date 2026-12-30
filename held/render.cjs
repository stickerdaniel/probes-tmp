const fs = require("node:fs"), path = require("node:path"), { execFileSync } = require("node:child_process");
const Handlebars = require("handlebars");
const [root, code, tauri, plugins, nsis, hooks, version, files, out] = process.argv.slice(2).map((a) => path.resolve(a));
const v = process.argv[8];
const work = path.join(root, `work-${path.basename(out, ".exe")}`);
fs.mkdirSync(work, { recursive: true });
const from = path.join(tauri, "crates/tauri-bundler/src/bundle/windows/nsis");
const bom = (text) => `\ufeff${text}`;
const copy = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { fs.mkdirSync(path.join(work, path.relative(path.join(from, "includes"), p)), { recursive: true }); copy(p); } else fs.writeFileSync(path.join(work, path.relative(path.join(from, "includes"), p)), fs.readFileSync(p)); } };
copy(path.join(from, "includes"));
fs.writeFileSync(path.join(work, "English.nsh"), bom(fs.readFileSync(path.join(from, "languages/English.nsh"), "utf8").replace(/^\ufeff/, "")));
const escaped = { '"': '$\\"', "$": "$$", "`": "$\\`", "\n": "$\\n", "\t": "$\\t", "\r": "$\\r" };
Handlebars.Utils.escapeExpression = (s) => s === undefined || s === null || s === false && s !== false ? "" : String(s).replace(/["$`\n\t\r]/g, (c) => escaped[c]);
Handlebars.registerHelper("or", (a, b) => a || b);
Handlebars.registerHelper("association-description", (a, b) => a || `${b} File`);
Handlebars.registerHelper("no-escape", (a) => new Handlebars.SafeString(a));
const at = (name) => path.join(files, name);
const resources = Object.fromEntries(["ownmcp.exe", "ownmcp-stdio.exe", "ownmcp-sqlcipher.node", "ownmcp-icu.dll", "icudt79l.dat", "repair.txt"].map((name) => [at(name), ["", name]]));
const data = { additional_plugins_paths: [plugins], additional_plugins_path: plugins, tauri_dir: path.join(code, "apps/desktop/src-tauri"), arch: "x64", installer_target: "x86-unicode", unicode: true, bundle_id: "dev.example.held", manufacturer: "Example", product_name: "OwnMCP", short_description: "OwnMCP", homepage: "", copyright: "", version: `0.${v}.0`, version_with_build: `0.${v}.0.0`, allow_downgrades: process.env.DOWNGRADES !== "false", installer_hooks: hooks, compression: "zlib", install_mode: "currentUser", languages: ["English"], display_language_selector: false, language_files: [path.join(work, "English.nsh")], main_binary_name: "ownmcp-desktop", main_binary_path: at("ownmcp-desktop.exe"), out_file: "nsis-output.exe", resources_ancestors: [], resources_dirs: [], resources, binaries: { [at("ownmcp-engine.exe")]: "ownmcp-engine.exe" }, estimated_size: 1000, deep_link_protocols: ["heldprobe"], webview2_installer_args: "/silent", install_webview2_mode: "" };
const template = fs.readFileSync(path.join(code, "apps/desktop/src-tauri/windows/installer.nsi"), "utf8").replace(/^\ufeff/, "");
fs.writeFileSync(path.join(work, "installer.nsi"), bom(Handlebars.compile(template)(data)));
try { execFileSync(path.join(nsis, "makensis.exe"), ["-INPUTCHARSET", "UTF8", "-OUTPUTCHARSET", "UTF8", "-V2", path.join(work, "installer.nsi")], { cwd: work, encoding: "utf8", stdio: "pipe" }); }
catch (e) { console.log(`::error title=makensis::${`${e.stdout}${e.stderr}`.slice(-3000).replace(/\r?\n/g, "%0A")}`); process.exit(1); }
fs.renameSync(path.join(work, "nsis-output.exe"), out);
