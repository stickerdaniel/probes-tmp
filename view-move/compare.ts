import { DateTime } from "effect";

const [before, after] = [process.env.BEFORE, process.env.AFTER];
const file = "apps/desktop/src/effect/catalog.ts";
const old = await import(`${before}/${file}`);
const now = await import(`${after}/${file}`);
const { catalog } = await import(`${after}/packages/contracts/errors.ts`);
if (JSON.stringify(Object.keys(catalog)) !== JSON.stringify(Object.keys((await import(`${before}/packages/contracts/errors.ts`)).catalog))) throw new Error("The error classes differ.");
const today = new Date();
today.setHours(23, 59, 0, 0);
const times = [today, new Date(2099, 11, 24, 14, 5), new Date(2020, 0, 1, 0, 0)].map((at) => ({ until: DateTime.fromDateUnsafe(at), untilOrigin: "provider" }));
const reasons = (tag: string, all: ReadonlyArray<string>) => all.map((reason) => ({ _tag: tag, reason }));
const details = [{ origin: "core", text: "x" }];
const special: Record<string, ReadonlyArray<object>> = {
  RateLimited: [...times.map((at) => ({ _tag: "RateLimited", ...at })), ...reasons("RateLimited", ["shareExpired", "shareTimeUnavailable", "requestAllowance"])],
  OutsideSchedule: [...times.map((opensAt) => ({ _tag: "OutsideSchedule", opensAt })), ...reasons("OutsideSchedule", ["noRule", "noJointOpening"])],
  Cooldown: times.flatMap((at) => [{ _tag: "Cooldown", ...at }, { _tag: "Cooldown", ...at, attempted: true }]),
  InputInvalid: [undefined, [], ["/input"], ["/id"], ["/principal/profile"], ["/grant/principal/profile"], ["/tool"], ["/input/text", "/input/tag~1name/0"]].flatMap((paths) => [{ _tag: "InputInvalid", details, ...(paths === undefined ? {} : { paths }) }, { _tag: "InputInvalid", details, reason: "intentConflict", read: "limit show", ...(paths === undefined ? {} : { paths }) }]),
  StorageFull: ["volume", "quota", "pageCeiling", "cannotGrow"].flatMap((limit) => [{ _tag: "StorageFull", store: "s", limit }, { _tag: "StorageFull", store: "s", limit, accountRuns: true }]),
  StoreMissing: ["journal", "settings", "accounts", "account_list"].map((store) => ({ _tag: "StoreMissing", store })),
  AccountDisconnected: [{ _tag: "AccountDisconnected", accounts: ["a"] }, { _tag: "AccountDisconnected", accounts: ["a", "b"] }],
  SessionUnavailable: [{ _tag: "SessionUnavailable" }, { _tag: "SessionUnavailable", signIn: true }],
  NotSaved: [{ _tag: "NotSaved" }, { _tag: "NotSaved", accountRuns: true }],
  StoreLocked: [{ _tag: "StoreLocked" }, { _tag: "StoreLocked", keyringLocked: true }],
  StoreRefused: [{ _tag: "StoreRefused" }, ...reasons("StoreRefused", ["key_missing", "key_malformed", "unreadable", "newer_version", "installation_unreadable"])],
  InvalidConfig: reasons("InvalidConfig", ["malformed", "duplicate_key", "unsupported_syntax"]),
  BrowserMissing: reasons("BrowserMissing", ["absent", "version", "channel"]),
  UpstreamChanged: [{ _tag: "UpstreamChanged" }, { _tag: "UpstreamChanged", derived: "d" }],
  AccountRequired: [{ _tag: "AccountRequired" }, { _tag: "AccountRequired", choices: ["a", "b"] }],
  SettingRefused: [{ _tag: "SettingRefused", setting: "s" }],
  SettingsConflict: ["schedule show", "limit show", "client access"].map((read) => ({ _tag: "SettingsConflict", read })),
  SettingHistoryUnavailable: [{ _tag: "SettingHistoryUnavailable", read: "limit show" }],
  ClientRegistrationChanged: [{ _tag: "ClientRegistrationChanged", receipt: "r" }],
  ClientRegistrationBusy: [{ _tag: "ClientRegistrationBusy", operation: "o" }],
};
const classes = Object.keys(catalog);
const errors = classes.flatMap((tag) => special[tag] ?? [{ _tag: tag }]);
const copies = { old: await import(`${before}/apps/desktop/src/effect/account-copy.ts`), now: await import(`${after}/apps/desktop/src/effect/account-copy.ts`) };
const placesOf = (from: typeof old, { changing }: { readonly changing: Record<string, (label: string) => object> }) => ({ ...from.places, ...Object.fromEntries(Object.entries(changing).map(([name, place]) => [`changing ${name}`, place("Ada")])), resuming: from.resuming("Ada"), nothingCleared: { ...from.places.clear, failed: "Nothing was cleared." } });
const [oldPlaces, newPlaces] = [placesOf(old, copies.old), placesOf(now, copies.now)];
if (JSON.stringify(oldPlaces) !== JSON.stringify(newPlaces)) throw new Error("The places differ.");
let compared = 0;
const differ: Array<object> = [];
const texts = new Set<string>();
for (const error of errors)
  for (const name of Object.keys(oldPlaces))
    for (const shown of [undefined, [], ["text"], ["conversation", "text", "tag/name"]]) {
      const [was, is] = [old.failureText(error, oldPlaces[name], shown), now.failureText(error, newPlaces[name], shown)];
      compared += 1;
      texts.add(was);
      if (was !== is) differ.push({ error, name, was, is });
    }
console.log(JSON.stringify({ zone: Intl.DateTimeFormat().resolvedOptions().timeZone, classes: classes.length, errors: errors.length, places: Object.keys(oldPlaces).length, compared, distinctTexts: texts.size, differ: differ.length }));
if (differ.length > 0) {
  console.log(JSON.stringify(differ.slice(0, 2)));
  console.log("DIFFERENT VARIANTS", JSON.stringify([...new Set(differ.map((one) => JSON.stringify(Object(one).error)))]));
  process.exitCode = 1;
}
