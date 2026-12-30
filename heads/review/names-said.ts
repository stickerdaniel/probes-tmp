import { runAll, session, structure } from "./harness.ts";
const dot = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16'%3E%3Crect width='16' height='16' fill='blue'/%3E%3C/svg%3E";
const cases = {
  buttonNameOfFixture: { html: `<button class=r><span>4f9a2b</span><span>7c1e8d</span></button>` },
  labelledTwo: { html: `<p id=l>Password:</p><p id=v class=r>correcthorse</p><button aria-labelledby="l v">Copy</button>` },
  labelledHidden: { html: `<div role=img aria-labelledby="l v"></div><div aria-hidden=true><span id=l>Password:</span> <span id=v class=r>correcthorse</span></div>` },
  labelledKeyParts: { html: `<div aria-hidden=true class=r><span id=a>4f9a2b</span><span id=b>7c1e8d</span></div><button aria-labelledby="a b">x</button>` },
  imgAlt: { html: `<button class=r><img alt="Password:" src="${dot}"> correcthorse</button>` },
  headingIcon: { html: `<h2 class=r><img alt="Password:" src="${dot}"> correcthorse</h2>` },
  selectIn: { html: `<div role=heading class=r>Password: <select class=r><option>correcthorse<option>other</select></div>` },
};
const s = await session(cases);
for (const name of Object.keys(cases)) { await s.go(name); const l: any = await s.look(name); console.log(name, "|", l.verdict, "|", JSON.stringify((await s.names(structure)).slice(1))); }
s.stop(); process.exit(0);
