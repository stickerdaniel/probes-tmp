(() => {
  const events = [];
  const requests = [];
  const ipc = [];
  const nameOf = (target) => {
    if (target === window) return "window";
    if (target === document) return "document";
    if (!(target instanceof Element)) return "none";
    const button = target.closest("button");
    if (button?.id === "front-plain") return "plain";
    if (button !== null && button !== undefined) return `${button.closest("[role=dialog]") === null ? "page" : "dialog"}: ${button.textContent.trim() || button.getAttribute("aria-label")}`;
    return `${target.localName}${target.getAttribute("role") === null ? "" : `[${target.getAttribute("role")}]`}`;
  };
  for (const kind of ["keydown", "keypress", "keyup", "mousedown", "mouseup", "click", "focus", "blur", "visibilitychange"])
    window.addEventListener(
      kind,
      (event) => {
        const seen = { at: Date.now(), kind, target: nameOf(event.target), key: event.key, repeat: event.repeat, detail: event.detail, trusted: event.isTrusted, active: nameOf(document.activeElement), focused: document.hasFocus() };
        events.push(seen);
        if (kind !== "focus" && kind !== "blur") setTimeout(() => void (seen.prevented = event.defaultPrevented), 0);
      },
      true,
    );
  const fetched = window.fetch.bind(window);
  window.fetch = (resource, options) => {
    if (String(resource).endsWith("/rpc_send") && options?.body !== undefined) {
      const text = typeof options.body === "string" ? options.body : new TextDecoder().decode(options.body);
      if (text.includes("account connect")) requests.push({ at: Date.now(), text: text.slice(0, 600) });
    }
    const answer = fetched(resource, options);
    const command = /ipc\.localhost\/([\w%|:]+)/.exec(String(resource))?.[1];
    if (["rpc_open", "engine_front", "rpc_close"].includes(command)) {
      const call = { at: Date.now(), command };
      ipc.push(call);
      answer.then(async (response) => {
        const copy = response.clone();
        call.answered = Date.now();
        call.outcome = response.headers.get("Tauri-Response");
        call.text = (await copy.text()).slice(0, 200);
      }, (error) => void (call.outcome = String(error)));
    }
    return answer;
  };
  const dialog = () => document.querySelector("[data-slot=dialog-content][data-open]") ?? document.querySelector("[data-slot=dialog-content]");
  const button = (name) => {
    if (name === "plain") return document.querySelector("#front-plain");
    if (name === "Add account") return document.querySelector("[data-slot=empty] button");
    if (name === "Continue") return document.querySelector("[data-sign-in] button");
    return [...(dialog()?.querySelectorAll("button") ?? [])].find((one) => one.textContent.trim() === name || one.getAttribute("aria-label") === name) ?? null;
  };
  const middle = (element) => {
    if (element === null || element === undefined) return null;
    const { x, y, width, height } = element.getBoundingClientRect();
    return width === 0 ? null : { x: x + width / 2, y: y + height / 2, ratio: devicePixelRatio };
  };
  const internals = () => window.__TAURI_INTERNALS__;
  const burst = async (calls) => {
    const opened = await Promise.allSettled(Array.from({ length: calls }, () => internals().invoke("rpc_open", { incoming: `__CHANNEL__:${internals().transformCallback(() => undefined)}` })));
    for (const call of opened) if (call.status === "fulfilled") await internals().invoke("rpc_close", { id: call.value });
    return opened.map((call) => (call.status === "fulfilled" ? "open" : String(call.reason)));
  };
  window.front = {
    burst,
    events,
    requests,
    ipc,
    has: (name) => button(name) !== null && document.getAnimations().length === 0,
    press: (name) => button(name) !== null && (button(name).click(), true),
    place: (name) => middle(button(name)),
    neutral: () => (dialog() === null ? { x: 300, y: innerHeight - 60, ratio: devicePixelRatio, over: nameOf(document.elementFromPoint(300, innerHeight - 60)) } : { ...middle(dialog().querySelector("h2")), over: "title" }),
    focus: (name) => {
      button(name)?.focus();
      return document.hasFocus() && document.activeElement === button(name);
    },
    active: () => ({ name: nameOf(document.activeElement), focused: document.hasFocus() }),
    isOn: (name) => document.hasFocus() && button(name) !== null && document.activeElement === button(name),
    buttons: () => [...document.querySelectorAll("[data-slot=dialog-content] button, [data-sign-in] button, [data-slot=empty] button")].map((one) => nameOf(one)),
    title: () => dialog()?.querySelector("h2")?.textContent ?? null,
    addPlain: () => {
      const plain = Object.assign(document.createElement("button"), { id: "front-plain", type: "button", textContent: "Plain button" });
      plain.style.cssText = "position:fixed;right:40px;top:300px;width:150px;height:36px;border:1px solid black;background:white;color:black";
      document.body.append(plain);
      return true;
    },
    removePlain: () => (document.querySelector("#front-plain")?.remove(), true),
    state: () => ({ url: location.pathname, title: dialog()?.querySelector("h2")?.textContent ?? null, text: document.body.innerText.slice(0, 600), active: nameOf(document.activeElement) }),
  };
})();
