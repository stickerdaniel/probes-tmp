(() => {
  const say = (text) => window.webkit?.messageHandlers?.say?.postMessage(text);
  const held = () => { const a = document.activeElement; return a === null ? "null" : a === document.body ? "body" : `${a.tagName} "${(a.getAttribute("aria-label") ?? a.textContent ?? "").trim().slice(0, 40)}"`; };
  window.heldNow = held;
  const until = async (what, find) => { for (let i = 0; i < 200; i++) { const found = find(); if (found) return found; await new Promise((r) => setTimeout(r, 50)); } throw new Error("missing: " + what); };
  const button = (name, root = document) => [...root.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").trim() === name && b.checkVisibility());
  window.probeSetup = async () => {
    await until("shell", () => window.ownmcpShell && document.querySelector("[data-location]"));
    const shell = window.ownmcpShell;
    const logo = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/></svg>';
    shell.access = { ...shell.access, accounts: [], integrations: { linkedin: { label: "LinkedIn", logo, actions: [] } } };
    shell.answering = true;
    shell.phase({ phase: "running", since: Date.now(), episode: 1, version: "0.1.0" });
    (await until("add", () => button("Add account"))).click();
    (await until("connect", () => button("Connect", document.querySelector("[role=dialog]") ?? document.createElement("i")))).click();
    await until("start", () => shell.signIns.starts.length === 1);
    await new Promise((r) => setTimeout(r, 300));
    const dialog = document.querySelector("[role=dialog]");
    [...dialog.querySelectorAll("button")].at(-1).click();
    await until("closed", () => document.querySelector("[role=dialog]") === null);
    shell.moveSignIn({ state: "cancelled", by: "window" });
    await until("cross", () => button("Remove this row"));
    await new Promise((r) => setTimeout(r, 1500));
    document.activeElement?.blur?.();
    document.addEventListener("click", (event) => { say(`click on ${event.target.tagName}, focus on ${held()}`); setTimeout(() => say(`0.5 s later: rows ${document.querySelectorAll("[data-account]").length}, focus on ${held()}`), 500); setTimeout(() => say(`3 s later: focus on ${held()}`), 3000); }, true);
    return `focus on ${held()}`;
  };
})();
