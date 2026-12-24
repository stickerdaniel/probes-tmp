import fs from "node:fs";

const file = "src-tauri/src/bridge.rs";
const kept = fs.readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const busyOnly = "error.raw_os_error() == Some(ERROR_PIPE_BUSY as i32) && ";
const limit = " && std::time::Instant::now() + BUSY_PAUSE <= end";
const opens = "    let pipe = free_instance(endpoint).await?;\n";

const faults = {
  "no retry": [opens, "    let pipe = tokio::net::windows::named_pipe::ClientOptions::new().open(endpoint)?;\n", "a_call_arrives_at_a_busy_pipe_that_gets_a_free_instance"],
  "a retry at every error": [busyOnly, "", "a_call_to_an_absent_pipe_fails_at_once"],
  "no limit": [limit, "", "a_call_to_a_pipe_that_stays_busy_fails_after_two_seconds"],
  "no check after a retry": [opens, `    let started = std::time::Instant::now();\n${opens}    if started.elapsed() >= BUSY_PAUSE {\n        return Ok((pipe, None));\n    }\n`, "a_busy_pipe_whose_name_carries_another_users_sid_gets_no_byte_once_it_is_free"],
  "no check of the page": ["if state.page != page {", "if state.page != page && page == u64::MAX {", "a_call_that_waits_for_a_busy_pipe_across_a_page_load_gets_no_connection"],
} as const;

const [only, ...flags] = process.argv.slice(2);
let missed = 0;
for (const [name, [from, to, test]] of Object.entries(faults)) {
  if (only !== undefined && only !== name) continue;
  if (kept.split(from).length !== 2) throw new Error(`${name}: the line is not there once.`);
  fs.writeFileSync(file, kept.replace(from, to));
  const ran = Bun.spawnSync(["cargo", "test", "--locked", "-p", "ownmcp", "--bin", "ownmcp", "--", ...flags, "bridge::tests::"], { stdout: "pipe", stderr: "pipe" });
  fs.writeFileSync(file, kept);
  const text = `${ran.stdout}${ran.stderr}`;
  const wanted = flags.length === 0 ? test : "a_pipe_that_another_user_serves_under_the_engines_name_gets_no_byte";
  const red = new RegExp(`${wanted} \\.\\.\\. FAILED`).test(text);
  if (!red) missed += 1;
  console.log(`## ${name}: ${red ? "red" : "NOT RED"}`);
  console.log(text.split(/\r?\n/).filter((line) => /FAILED|left:|right:|waited|did not end|test result|^error/.test(line)).join("\n"));
}
process.exit(missed === 0 ? 0 : 1);
