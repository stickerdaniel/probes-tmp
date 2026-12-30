export const tracked = (_pid: number) => undefined;
export const run = async (command: readonly string[], options: { readonly timeoutMs?: number } = {}) => {
  const child = Bun.spawn([...command], { env: process.env, stdin: "ignore", stdout: "pipe", stderr: "pipe" });
  const timer = setTimeout(() => child.kill("SIGKILL"), options.timeoutMs ?? 30_000);
  const [stdout, stderr, exitCode] = await Promise.all([new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
  clearTimeout(timer);
  return { stdout, stderr, exitCode, ms: 0 };
};
