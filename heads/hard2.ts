import { recorded } from "../test/feed.ts";
const size = Number(process.argv[2]); const pick = process.argv.slice(3).map((one) => one.replace("BS", "\\"));
const fill = (one: (i: number) => string) => { let text = ""; for (let i = 0; text.length < size; i += 1) text += one(i); return text.slice(0, size); };
const texts: Record<string, () => string> = {
  dots: () => `://${"a.".repeat(size / 2)}@`, pipes: () => `://${"f|".repeat(size / 2)}@`, upper: () => `://${"UC".repeat(size / 2)}@`,
  percent: () => `%3A%2F%2F${"a.".repeat(size / 2)}@`,
  lengths: () => fill((i) => `://${"a".repeat(8 + i)}@ `), lengthsthen: () => `${fill((i) => `://${"a".repeat(8 + i)}@ `).slice(0, size / 2)}@ ${"a".repeat(size / 2)}`,
  many: () => fill((i) => `password=abcdefgh${i}&`), manyshort: () => fill((i) => `password=${i.toString(36)}&`), users: () => fill((i) => `://user${i}:p${i}@ `),
  json: () => `{${fill((i) => `"password":"abcdefgh${i}",`)}"a":1}`,
  header: () => fill(() => "eyJhbGciOiJ."), periodic: () => `://${"ab".repeat(size / 40)}@ ${"ab".repeat(size / 2 - size / 40)}`,
  base64: () => `://${"QUFB".repeat(size / 40)}@ ${"QUFB".repeat(size / 5)}`,
};
for (const name of pick) {
  const [form, unit] = [name.slice(0, 1), name.slice(1)]; const long = unit.repeat(size / unit.length); const text = form === "p" ? long : form === "h" ? `://${long}@` : `%3A%2F%2F${long}@`; const at = process.cpuUsage(); const wall = performance.now();
  const { requests } = await recorded({}, [{ id: "a", body: text, type: "text/html", answered: { "content-type": "text/html" } } as never]);
  const u = process.cpuUsage(at); const kept = requests[0]?.received as { state: string; text?: string };
  console.log(`${name} ${size}: ${((u.user + u.system) / 1e6 / (size / 1048576)).toFixed(2)} s/MiB cpu, ${((performance.now() - wall) / 1000).toFixed(2)} s, ${kept.state} ${kept.text?.slice(0, 60)}`);
}
