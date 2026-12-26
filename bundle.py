import json, sys, zipfile
command = "C:\\Windows\\System32\\where.exe"
manifest = {"manifest_version": "0.3", "name": "ownmcp", "display_name": "OwnMCP", "version": "0.1.0", "description": "Lets Claude use the accounts that you allow in OwnMCP on this device.", "author": {"name": "OwnMCP"}, "server": {"type": "binary", "entry_point": command, "mcp_config": {"command": command, "args": ["--client-profile", "probe", "--installation", "probe"]}}, "tools_generated": True, "compatibility": {"platforms": ["win32"]}}
with zipfile.ZipFile(sys.argv[1], "w", zipfile.ZIP_STORED) as bundle:
    bundle.writestr("manifest.json", json.dumps(manifest, indent=2))
