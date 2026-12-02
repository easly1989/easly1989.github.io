"""Sets the passphrase for the room's test switches and the debug panel (`?debug`, gl/gate.js).

    python tools/debug-key.py

It asks for the passphrase twice, without showing it, and writes only its PBKDF2 hash and salt to
gl/debug-key.js, which is committed. The passphrase itself goes nowhere: keep it in a password
manager or in ~/.claude-env/. Run it again to change the passphrase."""
import getpass
import hashlib
import os
import sys

ITERATIONS = 600000
path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "gl", "debug-key.js")

first = getpass.getpass("Passphrase: ")
if len(first) < 12:
    sys.exit("At least 12 characters: it is the only thing keeping the switches shut.")
if getpass.getpass("Again: ") != first:
    sys.exit("They differ.")
salt = os.urandom(16)
digest = hashlib.pbkdf2_hmac("sha256", first.encode("utf-8"), salt, ITERATIONS)
text = (
    "// The hash of the owner's passphrase (tools/debug-key.py writes this file). Empty: no key is set, and the room's test switches stay shut for everyone.\n"
    f'export const KEY = {{ salt: "{salt.hex()}", iterations: {ITERATIONS}, hash: "{digest.hex()}" }};\n'
)
with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write(text)
print("Written:", os.path.normpath(path))
