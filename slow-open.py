path = "apps/desktop/e2e/assistant-connect.e2e.ts"
text = open(path, encoding="utf-8").read()
old = "  await page.setViewportSize({ width: 390, height: 720 });\n  const destination"
assert text.count(old) == 1
new = """  await page.addInitScript(() => addEventListener("DOMContentLoaded", () => document.head.insertAdjacentHTML("beforeend", "<style>[data-slot=dialog-content] { animation-duration: 3s !important }</style>")));\n""" + old
open(path, "w", encoding="utf-8", newline="").write(text.replace(old, new))
