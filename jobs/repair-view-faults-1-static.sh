(cd apps/desktop && bunx playwright install --with-deps chromium)
SHARE=1/2 python3 -I "$PROBE/heads/repair.py"
