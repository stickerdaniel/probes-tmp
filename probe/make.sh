set -eu
sha=$1
cat > .github/workflows/registry.yml <<YAML
name: registry trust
on:
  push:
    branches: [probe/ownmcp-registry-trust]
permissions:
  contents: read
env:
  CARGO_TERM_COLOR: never
  CARGO_INCREMENTAL: "0"
defaults:
  run:
    shell: bash
jobs:
  trust:
    strategy:
      fail-fast: false
      matrix:
        os: [macos-15, macos-26, windows-latest, ubuntu-latest]
    runs-on: \${{ matrix.os }}
    timeout-minutes: 40
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with: { repository: ownmcp/ownmcp, ref: $sha, persist-credentials: false }
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1
        with: { path: probe-source, persist-credentials: false }
      - uses: oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6
        with: { bun-version: 1.4.5, no-cache: true }
      - run: bun scripts/rust-toolchain.ts
      - name: Test the crate
        working-directory: apps/desktop
        run: mkdir -p "\$RUNNER_TEMP/results"; set -o pipefail; time cargo test --locked -p ownmcp-trust 2>&1 | tee "\$RUNNER_TEMP/results/tests.txt"
      - name: Check the format and lint the crate
        if: \${{ !cancelled() && matrix.os == 'ubuntu-latest' }}
        working-directory: apps/desktop
        run: cargo fmt --all --check && cargo clippy --locked -p ownmcp-trust --all-targets && cd ../.. && bun install --frozen-lockfile --ignore-scripts && bun run typecheck && bun run lint && bun run check:boundaries && bun test ./release
      - name: Run the kill test five more times
        if: \${{ !cancelled() }}
        working-directory: apps/desktop
        run: set -o pipefail; for round in 1 2 3 4 5; do cargo test --locked -p ownmcp-trust --test registry -- --exact a_killed_refresh_leaves_a_whole_state_and_no_lower_version; done 2>&1 | tee "\$RUNNER_TEMP/results/kills.txt"
      - name: Build the example
        if: \${{ !cancelled() }}
        working-directory: apps/desktop
        run: cargo build --locked -p ownmcp-trust --example check
      - name: Mount a small volume
        if: \${{ !cancelled() }}
        run: |
          case "\$RUNNER_OS" in
            Linux) mkdir -p "\$RUNNER_TEMP/small"; sudo mount -t tmpfs -o size=256k,mode=1777 tmpfs "\$RUNNER_TEMP/small"; echo "SMALL=\$RUNNER_TEMP/small" >> "\$GITHUB_ENV" ;;
            macOS) hdiutil create -size 4m -fs APFS -volname small "\$RUNNER_TEMP/small.dmg"; hdiutil attach -nobrowse -mountpoint "\$RUNNER_TEMP/small" "\$RUNNER_TEMP/small.dmg"; echo "SMALL=\$RUNNER_TEMP/small" >> "\$GITHUB_ENV" ;;
            Windows)
              printf 'create vdisk file=C:\\\\small.vhd maximum=16\r\nselect vdisk file=C:\\\\small.vhd\r\nattach vdisk\r\ncreate partition primary\r\nformat fs=ntfs quick label=small\r\nassign letter=T\r\n' > small.txt
              MSYS_NO_PATHCONV=1 timeout 120 diskpart /s small.txt < /dev/null; echo 'SMALL=T:\\' >> "\$GITHUB_ENV" ;;
          esac
      - name: Refresh on a full volume
        if: \${{ !cancelled() }}
        run: set -o pipefail; bun probe-source/probe/full.ts "\$SMALL" "\$PWD/apps/desktop/target/debug/examples/check\$([ "\$RUNNER_OS" = Windows ] && echo .exe)" "\$PWD/release/tuf/fixtures" 2>&1 | tee "\$RUNNER_TEMP/results/full.txt"
      - uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9
        if: always()
        with: { name: "results-\${{ matrix.os }}", path: "\${{ runner.temp }}/results" }
YAML
