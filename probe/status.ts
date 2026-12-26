import { dlopen, FFIType, ptr } from "bun:ffi";
import { credentialId } from "../../../packages/mirror/credential.ts";
const { i32, u32, ptr: p } = FFIType;
const { symbols } = dlopen("/System/Library/Frameworks/Security.framework/Security", { SecKeychainFindGenericPassword: { args: [p, u32, p, u32, p, p, p, p], returns: i32 } });
const [name, account] = [Buffer.from("dev.ownmcp.desktop"), Buffer.from(credentialId({ purpose: "mirror", account: "a", generation: "g1" }))];
const out = new BigUint64Array(1);
console.log("status of the search", symbols.SecKeychainFindGenericPassword(null, name.length, ptr(name), account.length, ptr(account), null, null, ptr(out)));
