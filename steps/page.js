window.steps = async ({ rounds, variants, more = 0 }) => {
  const logo = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>';
  const pause = (time) => new Promise((done) => setTimeout(done, time));
  const frame = () => new Promise((done) => requestAnimationFrame(done));
  const badge = () => document.querySelector("[data-location] [data-slot=badge]")?.textContent;
  const until = async (what, ready) => {
    for (let count = 0; count < 750; count += 1) {
      if (ready()) return;
      await pause(20);
    }
    throw new Error(`waited 15 s for ${what}, the badge says ${badge()}`);
  };
  const enroll = (state) => {
    const shell = window.ownmcpShell;
    const accounts = [["linkedin-1", "alex-morgan", state], ["linkedin-2", "sam-lee", "paused"]].map(([selector, label, held]) => ({ selector, label, integration: "linkedin", state: held }));
    shell.access = { ...shell.access, accounts, integrations: { linkedin: { label: "LinkedIn", logo, actions: [] } } };
    window.next = state === "active" ? "Connected" : "Disconnected";
  };
  const step = async (state) => {
    enroll(state);
    const text = window.next;
    const timed = { text: 0, layout: 0, first: 0, second: 0, gap: 0 };
    let open = true;
    const drawn = new Promise((done) => {
      const observer = new MutationObserver(() => {
        if (badge() !== text) return;
        observer.disconnect();
        const seen = performance.now();
        timed.text = seen - started;
        document.body.getBoundingClientRect();
        timed.layout = performance.now() - seen;
        requestAnimationFrame(() => {
          timed.first = performance.now() - started;
          requestAnimationFrame(() => {
            timed.second = performance.now() - started;
            done();
          });
        });
      });
      observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true });
    });
    const started = performance.now();
    let last = started;
    const tick = () => {
      const now = performance.now();
      timed.gap = Math.max(timed.gap, now - last);
      last = now;
      if (open) setTimeout(tick, 0);
    };
    setTimeout(tick, 0);
    window.dispatchEvent(new Event("focus"));
    await Promise.race([drawn, pause(10_000)]);
    open = false;
    if (timed.second === 0) throw new Error(`the badge did not change to ${text}, it says ${badge()}`);
    return timed;
  };
  const shuffled = (list) => list.map((item) => [Math.random(), item]).sort(([left], [right]) => left - right).map(([, item]) => item);

  await until("the app", () => window.ownmcpFloor === true || document.querySelector("[data-location]") !== null);
  enroll("active");
  window.ownmcpShell.answering = true;
  window.ownmcpShell.phase({ phase: "running", since: Date.now(), episode: 1, version: "0.1.0" });
  await until("Connected", () => badge() === "Connected");
  await pause(1_000);
  const style = document.head.appendChild(document.createElement("style"));
  const rows = [];
  for (let round = 0; round < rounds; round += 1) {
    for (const { name, css } of shuffled(variants)) {
      style.textContent = css;
      await pause(200);
      const start = performance.now();
      for (let count = 0; count < 10; count += 1) await frame();
      const rest = (performance.now() - start) / 10;
      const timed = await step("disconnected");
      await pause(200);
      await step("active");
      await pause(100);
      rows.push({ name, round, rest, ...timed });
    }
  }
  style.textContent = "";
  const menus = [];
  const item = () => [...document.querySelectorAll("[role=menuitem]")].some((entry) => entry.checkVisibility({ visibilityProperty: true }));
  try {
    for (let round = 0; round < more; round += 1) {
      await pause(300);
      const started = performance.now();
      document.querySelector("button[aria-label=More]").click();
      while (!item() && performance.now() - started < 5_000) await pause(0);
      const shown = performance.now() - started;
      await frame();
      await frame();
      menus.push({ shown, drawn: performance.now() - started });
      document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }));
      await until("the closed menu", () => !item());
    }
  } catch (error) {
    menus.push({ error: String(error) });
  }
  return { agent: navigator.userAgent, density: devicePixelRatio, size: [innerWidth, innerHeight], visible: document.visibilityState, rows, menus };
};
