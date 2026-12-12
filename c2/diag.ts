import fs from "node:fs";
import path from "node:path";
import { Database } from "bun:sqlite";
import { Effect } from "effect";
import { installationIn } from "../src/clients/installation.ts";
import { daclOf, othersIn } from "../src/windows/acl.ts";
import { currentUserSid } from "../src/windows/pipe.ts";
import { privateOnWindows } from "./configurator-fixture.ts";

const root = fs.mkdtempSync(path.join(process.env["TEMP"] ?? ".", "diag-"));
privateOnWindows(root);
const data = path.join(root, "data");
console.log("installation", JSON.stringify(await Effect.runPromise(Effect.result(installationIn(data)))));
const file = path.join(data, "clients.sqlite");
try {
  fs.closeSync(fs.openSync(file, "a", 0o600));
  const db = new Database(file, { create: true, strict: true });
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("CREATE TABLE IF NOT EXISTS t (x)");
  console.log("sqlite ok", fs.readdirSync(data));
  for (const each of [root, data, file, `${file}-wal`, `${file}-shm`]) {
    const dacl = daclOf(each);
    console.log(each, JSON.stringify(dacl), JSON.stringify(dacl === undefined ? null : othersIn(dacl, currentUserSid())));
  }
  console.log("user", currentUserSid());
  db.close();
} catch (error) {
  console.log("failed", error);
}
