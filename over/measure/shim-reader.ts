import fs from "node:fs";

const { folder }: { readonly folder: string } = JSON.parse(process.env["MEASURE"] ?? "{}");
while (!fs.existsSync(`${folder}/read`)) Bun.sleepSync(10);
const buffer = new Uint8Array(64 * 1024);
let got = 0;
for (;;) {
  let read = 0;
  try {
    read = fs.readSync(0, buffer);
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "";
    if (code === "EAGAIN") {
      Bun.sleepSync(5);
      continue;
    }
    if (code !== "EOF" && code !== "EPIPE") throw error;
  }
  if (read === 0) break;
  got += read;
  fs.writeFileSync(`${folder}/got.new`, String(got));
  fs.renameSync(`${folder}/got.new`, `${folder}/got`);
}
fs.writeFileSync(`${folder}/end`, String(got));
