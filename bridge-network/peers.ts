import net from "node:net";

const never = ["0.0.0.0/8", "192.0.0.0/24", "192.0.2.0/24", "192.88.99.0/24", "198.18.0.0/15", "198.51.100.0/24", "203.0.113.0/24", "224.0.0.0/4", "240.0.0.0/4", "2001::/23", "2001:db8::/32", "2002::/16", "3fff::/20"];
const near = ["10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8", "169.254.0.0/16", "172.16.0.0/12", "192.168.0.0/16", "::1/128", "fc00::/7"];
const carriers = ["::ffff:", "64:ff9b::"];
const listOf = (blocks: readonly string[]) => {
  const list = new net.BlockList();
  for (const block of blocks) {
    const [address = "", bits] = block.split("/");
    if (net.isIPv6(address)) list.addSubnet(address, Number(bits), "ipv6");
    else {
      list.addSubnet(address, Number(bits), "ipv4");
      for (const carrier of carriers) list.addSubnet(`${carrier}${address}`, 96 + Number(bits), "ipv6");
    }
  }
  return list;
};
const lists = { never: listOf(never), near: listOf(near), unicast: listOf(["2000::/3", "::ffff:0:0/96", "64:ff9b::/96"]) };

export type Place = "public" | "near" | "never";
export const placeOf = (address: string): Place => {
  const family = net.isIPv4(address) ? "ipv4" : net.isIPv6(address) && !address.includes("%") ? "ipv6" : undefined;
  if (family === undefined || lists.never.check(address, family)) return "never";
  if (lists.near.check(address, family)) return "near";
  return family === "ipv4" || lists.unicast.check(address, family) ? "public" : "never";
};
if (import.meta.main) {
  const asked = (await Bun.stdin.text()).split("\n").filter(Boolean);
  process.stdout.write(asked.map((address) => `${address} ${placeOf(address)}`).join("\n"));
}
