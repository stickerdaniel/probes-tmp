globalThis.seen = [];
globalThis.port = undefined;
globalThis.open = () => {
  seen.length = 0;
  port = chrome.runtime.connectNative("dev.example.probe");
  port.onMessage.addListener((m) => seen.push({ at: Date.now(), length: m.a.length, clean: /^x*$/.test(m.a), b: m.b }));
  port.onDisconnect.addListener(() => seen.push({ at: Date.now(), gone: chrome.runtime.lastError?.message ?? "" }));
  return true;
};
globalThis.sendOf = (size) => { port.postMessage("x".repeat(size - 2)); return true; };
globalThis.shut = () => { port.disconnect(); return true; };
globalThis.tries = 0;
globalThis.kept = false;
globalThis.keep = () => {
  kept = true;
  tries = 0;
  const again = () => {
    if (!kept) return;
    tries += 1;
    open();
    port.onDisconnect.addListener(() => setTimeout(again, 1000));
  };
  again();
  return true;
};
globalThis.leave = () => { kept = false; port?.disconnect(); return true; };
