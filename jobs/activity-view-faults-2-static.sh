(cd apps/desktop && bunx playwright install --with-deps chromium)
SHARE=2/4 python3 -I "$PROBE/heads/view.py"
