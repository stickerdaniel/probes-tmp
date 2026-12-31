import pathlib, sys
file = pathlib.Path(sys.argv[1])
text = file.read_text()
old = 'const startPage = document("Fixture site", "<h1>Fixture site</h1>");'
new = '''const startPage = document("Fixture site", `<h1>Fixture site</h1><p>Signed out</p><form action="/login/finish"><input type="hidden" name="lasting" value="1"><button autofocus>Sign in as Ada</button></form>`);'''
assert text.count(old) == 1
file.write_text(text.replace(old, new))
