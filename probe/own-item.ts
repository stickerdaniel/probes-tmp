import { Effect, Layer } from "effect";
import { type CredentialRef, credentialId, Credentials, found, missing, ready, removal } from "./credential.ts";

const at = (ref: CredentialRef) => ({ service: "dev.ownmcp.desktop", name: credentialId(ref) });

const lookup = (ref: CredentialRef) => Effect.promise(async () => { const value = await Bun.secrets.get(at(ref)); return value === null ? missing : found(new Uint8Array(Buffer.from(value, "hex"))); });

export const layerDarwin = () =>
  Layer.succeed(Credentials)({
    lookup,
    create: (ref, key) => Effect.andThen(Effect.promise(() => Bun.secrets.set({ ...at(ref), value: Buffer.from(key).toString("hex") })), lookup(ref)),
    remove: (ref) => Effect.promise(async () => ((await Bun.secrets.delete(at(ref))) ? removal : missing)),
    keyring: Effect.succeed(ready),
  });
