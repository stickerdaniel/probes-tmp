(cd apps/desktop && bunx playwright install --with-deps chromium)
SHARE=2/3 python3 -I "$PROBE/heads/needs.py"
