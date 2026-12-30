import { readFileSync, writeFileSync } from "node:fs";
const root = process.argv[2];
const swap = (file, pairs) => {
  let text = readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  for (const [old, next] of pairs) {
    if (text.split(old).length !== 2) throw new Error(`${file}: ${old}`);
    text = text.replace(old, next);
  }
  writeFileSync(file, text);
};
swap(`${root}/Cargo.toml`, [["[profile.release]", '[[bin]]\nname = "probe-host"\npath = "src/bin/probe-host.rs"\n\n[profile.release]']]);
swap(`${root}/src/lib.rs`, [["    Stdio,\n}", "    Stdio,\n    NativeHost,\n}"], ['Role::Stdio => "stdio",', 'Role::Stdio => "stdio",\n            Role::NativeHost => "native-host",']]);
writeFileSync(`${root}/src/bin/probe-host.rs`, "fn main() {\n    ownmcp_launcher::launch(ownmcp_launcher::Role::NativeHost)\n}\n");
