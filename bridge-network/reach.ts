import dns from "node:dns/promises";
import net from "node:net";
import { type Place, placeOf } from "./peers.ts";

export class Refused extends Error {
  override name = "RequestRefused";
}
export type Peer = { readonly href: string; readonly serverName?: string };
export type Lookup = (name: string) => Promise<readonly string[]>;
export type Reach = (address: URL, signal?: AbortSignal | null) => Promise<Peer>;
type Site = { readonly address: string; readonly isNear: boolean };

const waitMillis = 10_000;
const staggerMillis = 250;
const ports: Readonly<Record<string, number>> = { "https:": 443, "wss:": 443, "http:": 80, "ws:": 80 };
const systemLookup: Lookup = async (name) => (await dns.lookup(name, { all: true })).map(({ address }) => address);

const within = <A>(work: Promise<A>, signal: AbortSignal) =>
  new Promise<A>((resolve, reject) => {
    const stop = () => reject(signal.reason);
    if (signal.aborted) return stop();
    signal.addEventListener("abort", stop, { once: true });
    work.then(resolve, reject).finally(() => signal.removeEventListener("abort", stop));
  });

const firstOf = async (addresses: readonly string[], port: number, signal: AbortSignal) => {
  const held: net.Socket[] = [];
  let isOver = false;
  const tries = addresses.map(async (host, index) => {
    await Bun.sleep(index * staggerMillis);
    if (isOver) throw new Error("over");
    return new Promise<string>((resolve, reject) => {
      const socket = net.connect({ host, port }, () => resolve(host));
      held.push(socket.on("error", reject));
    });
  });
  try {
    return await within(Promise.any(tries), signal);
  } finally {
    isOver = true;
    for (const socket of held) socket.destroy();
  }
};

export const reachOf = ({ site, lookup = systemLookup }: { readonly site?: Site; readonly lookup?: Lookup } = {}): Reach => {
  const underWay = new Map<string, Promise<readonly string[]>>();
  const answered = new Map<string, string>();
  const addressesOf = (name: string) => {
    const running = underWay.get(name) ?? lookup(name).finally(() => underWay.delete(name));
    underWay.set(name, running);
    return running;
  };
  const takenAt = ({ origin, protocol }: URL): readonly Place[] => {
    const isPlain = protocol === "http:" || protocol === "ws:";
    if (site?.isNear !== true || origin !== new URL(site.address).origin) return isPlain ? [] : ["public"];
    return isPlain ? ["near"] : ["public", "near"];
  };
  return async (address, given) => {
    const signal = AbortSignal.any([AbortSignal.timeout(waitMillis), ...(given == null ? [] : [given])]);
    const name = address.hostname.replace(/^\[|\]$/gu, "");
    const isLiteral = net.isIP(name) !== 0;
    const taken = takenAt(address);
    if (taken.length === 0) throw new Refused(address.origin);
    const found = isLiteral ? [name] : await within(addressesOf(name), signal);
    const usable = found.filter((each) => taken.includes(placeOf(each)));
    const [only] = usable;
    if (only === undefined) throw new Refused(address.origin);
    if (isLiteral) return { href: address.href };
    const key = address.host;
    const last = answered.get(key);
    const chosen = usable.length === 1 ? only : last !== undefined && usable.includes(last) ? last : await firstOf(usable, Number(address.port) || (ports[address.protocol] ?? 443), signal);
    answered.set(key, chosen);
    const peer = new URL(address);
    peer.hostname = net.isIPv6(chosen) ? `[${chosen}]` : chosen;
    return { href: peer.href, serverName: name };
  };
};
