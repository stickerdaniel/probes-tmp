import { S, runAll } from "./harness.ts";
const q = [S.slice(0, 4), S.slice(4, 8), S.slice(8, 12), S.slice(12)]; const s = `<b class=r>${S}</b>`; const w = (n: number) => "word ".repeat(n);
await runAll({
  paragraphAcross: { html: `<div style="columns:3;width:900px"><p>${w(70)}your key is ${s} keep it. ${w(50)}</p></div>` },
  paragraphLast: { html: `<div style="columns:2;width:800px"><p>${w(80)} ${s}</p></div>` },
  oneText: { html: `<div class=r style="columns:2;width:700px;color:#00f"><p style="margin:0">${w(60)} ${s} ${w(6)}</p></div>` },
  listInColumns: { html: `<ul style="columns:2;width:700px"><li>one<li>two<li>${s}<li>three<li>four ${s}<li>five</ul>` },
  preInColumns: { html: `<pre style="columns:2;width:900px">one\ntwo\nthree\nfour\n${s}\nfive</pre>` },
  codesByBreaks: { html: `<div style="columns:2;width:700px">first<br>second<br>third<br>${s}<br>fifth<br>${s}</div>` },
  sameNode: { html: `<div class=r style="columns:2;width:700px"><pre style="margin:0">a1\na2\na3\n${S}\na4\na5</pre></div>` },
  textBlock: { html: `<div class=r style="columns:3;width:900px">${w(50)} ${S} ${w(10)}</div>` },
  fieldInColumns: { html: `<div style="columns:2;width:900px"><p>${w(90)}<input type=password value=correcthorse class=r> ${w(3)}</p></div>` },
  imageInColumns: { html: `<div style="columns:2;width:900px"><p>${w(90)}<img width=200 height=40 src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Crect width='200' height='40' fill='red'/%3E%3C/svg%3E"> ${w(3)}</p></div>` },
  tableInColumns: { html: `<div style="columns:2;width:900px"><table>${"<tr><td>row<td>cell".repeat(9)}<tr><td>key<td>${s}<tr><td>row<td>cell</table></div>` },
  relativeInColumns: { html: `<div style="columns:2;width:900px"><p>${w(80)}<span style="position:relative">key ${s}</span> ${w(3)}</p></div>` },
});
