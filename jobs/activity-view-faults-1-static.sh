(cd apps/desktop && bunx playwright install --with-deps chromium)
SHARE=1/4 python3 -I "$PROBE/heads/view.py"
