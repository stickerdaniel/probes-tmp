type Step = { name?: string; uses?: string; if?: string; run?: string; with?: Record<string, unknown>; env?: Record<string, string>; id?: string };
type Job = { env?: Record<string, string>; steps: Step[]; [key: string]: unknown };
const [source = "", sha = "", target = ""] = Bun.argv.slice(2);
const workflow = Bun.YAML.parse(await Bun.file(source).text()) as { env: Record<string, string>; jobs: Record<string, Job> };
const dropped = (step: Step) => step.uses?.startsWith("actions/cache") === true || step.name === "Verify the checked-out candidate" || step.name === "Record the tested candidate" || step.name === "Remove the workspace crates from the compiled debug dependencies";
const native = /^(Describe the inputs of the (SQLCipher|ICU)|Build or verify the (SQLCipher|ICU)|Fetch the ICU4C)/u;
const steps = (name: string, from?: string) => {
  const all = workflow.jobs[name]?.steps ?? [];
  const start = from === undefined ? 0 : all.findIndex((step) => step.name === from);
  const setUp = all.findIndex((step) => step.run === "bun install --frozen-lockfile --ignore-scripts");
  return all
    .filter((step, index) => !dropped(step) && (from === undefined || index <= setUp || index >= start || native.test(step.name ?? "")))
    .map((step) => (step.uses?.startsWith("actions/checkout") === true ? { ...step, with: { repository: "ownmcp/ownmcp", ref: sha, "persist-credentials": false } } : step));
};
const checkout = "actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1";
const sign = {
  strategy: { "fail-fast": false, matrix: { os: ["windows-latest", "macos-latest", "ubuntu-latest"], copy: [1, 2] } },
  "runs-on": "${{ matrix.os }}",
  "timeout-minutes": 60,
  steps: [
    { uses: checkout, with: { repository: "ownmcp/ownmcp", ref: sha, "persist-credentials": false } },
    { uses: checkout, with: { "persist-credentials": false, path: "probe" } },
    { if: "runner.os == 'macOS'", run: "bash .github/chrome-stable.sh hold" },
    { if: "runner.os == 'Windows'", run: 'echo "TEMP=$RUNNER_TEMP" >> "$GITHUB_ENV"\necho "TMP=$RUNNER_TEMP" >> "$GITHUB_ENV"\necho "CC=clang" >> "$GITHUB_ENV"' },
    { uses: "oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6", with: { "bun-version": "1.4.5" } },
    { run: "bun install --frozen-lockfile --ignore-scripts\nbun packages/sqlcipher/build.ts build\nbun packages/icu/build.ts fetch\nbun packages/icu/build.ts build" },
    { if: "runner.os == 'Linux'", run: "bun scripts/apt-sources.ts && bun scripts/apt-get.ts update && bash .github/apt-packages.sh install platform" },
    { run: "bash .github/chrome-stable.sh\n(cd apps/desktop && bunx playwright install chromium --only-shell)" },
    { name: "The way through the sign-in", run: 'python3 -I probe/sign-in/patch.py || python -I probe/sign-in/patch.py\ncd apps/desktop\nrun="bun run playwright test --config e2e/interface/playwright.config.ts cases/connect.ts cases/systems.ts --workers=1 --repeat-each=3"\nif [ "$RUNNER_OS" = Linux ]; then\n  xvfb-run -a -s "-screen 0 1280x1024x24 -noreset" bash -c "openbox & until xprop -root _NET_SUPPORTING_WM_CHECK | grep -q \'window id\'; do sleep 0.1; done; $run"\nelse\n  $run\nfi' },
    { name: "The page at each failure", if: "failure()", run: 'find apps/desktop/target/playwright-interface -name error-context.md -exec sh -c \'echo "#### $1"; head -c 6000 "$1"\' _ {} \;' },
  ],
};
const jobs = {
  sign_in: sign,
  desktop_windows: { ...workflow.jobs["desktop_windows"], steps: steps("desktop_windows") },
  desktop_macos: { ...workflow.jobs["platform_macos"], steps: steps("platform_macos", "Build the interface") },
};
await Bun.write(target, `${JSON.stringify({ name: "ownmcp sign-in on each system", on: { push: { branches: ["probe/ownmcp-sign-in-systems"] } }, permissions: { contents: "read" }, env: workflow.env, defaults: { run: { shell: "bash" } }, jobs }, null, 2)}\n`);
