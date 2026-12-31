const real = globalThis.fetch;
globalThis.fetch = Object.assign(async (...args: Parameters<typeof fetch>) => {
  try {
    return await real(...args);
  } catch (cause) {
    const { name, code, message } = cause as { name?: string; code?: string; message?: string };
    if (name !== "AbortError") console.error(`FETCH ${name} ${code} ${message}`);
    throw cause;
  }
}, real);
