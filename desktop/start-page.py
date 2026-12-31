import pathlib, sys
file = pathlib.Path(sys.argv[1])
text = file.read_text()
old = 'const startPage = document("Fixture site", "<h1>Fixture site</h1>");'
new = '''const startPage = document("Fixture site", `<h1>Fixture site</h1><button autofocus onclick="fetch('/session', { method: 'POST', body: JSON.stringify({ account: 'a' }) }).then(({ status }) => { document.querySelector('p').textContent = 'Signed in as Ada, ' + status; })">Sign in as Ada</button><p>Signed out</p>`);'''
assert text.count(old) == 1
file.write_text(text.replace(old, new))
