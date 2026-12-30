const until = Number(process.argv[2]);
if (!(until - Date.now() < 300_000)) throw new Error("the deadline is missing or too far away");
let x = 0;
while (Date.now() < until) for (let i = 0; i < 1e5; i++) x += Math.sqrt(i);
process.exit(x > 0 ? 0 : 1);
