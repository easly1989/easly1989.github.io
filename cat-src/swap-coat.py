"""Puts another coat texture (a JPEG) into a glb, in place of its image named "coat", and writes the glb again: `python cat-src/swap-coat.py assets/willy.glb coat.jpg`.

The glb keeps everything else as it is, the packed meshes and the clips: only the bytes of the texture's buffer view change, and what comes after it in the file's buffer moves. The texture has to
be the size it was (the model's UVs are for it). See `retouch-coat.py`, which makes it."""
import json
import os
import struct
import sys

path, jpg = sys.argv[1], sys.argv[2]
data = open(path, "rb").read()
magic, version, _ = struct.unpack("<4sII", data[:12])
assert magic == b"glTF" and version == 2
off, chunks = 12, []
while off < len(data):
    n, t = struct.unpack("<II", data[off : off + 8])
    chunks.append([t, data[off + 8 : off + 8 + n]])
    off += 8 + n
meta = json.loads(chunks[0][1])
blob = chunks[1][1]
new = open(jpg, "rb").read()
assert new[:2] == b"\xff\xd8", "not a JPEG"
img = next(i for i in meta["images"] if i["name"] == "coat")
views = meta["bufferViews"]
target = img["bufferView"]


def size(jpeg):
    """The width and height of a JPEG, from its frame header."""
    i = 2
    while i < len(jpeg):
        marker, n = jpeg[i + 1], struct.unpack(">H", jpeg[i + 2 : i + 4])[0]
        if 0xC0 <= marker <= 0xCF and marker not in (0xC4, 0xC8, 0xCC):
            return struct.unpack(">HH", jpeg[i + 5 : i + 9])[::-1]
        i += 2 + n
    raise ValueError("no frame header in the JPEG")


old = blob[views[target].get("byteOffset", 0) : views[target].get("byteOffset", 0) + views[target]["byteLength"]]
assert size(new) == size(old), f"the coat is {size(old)} and the new one {size(new)}: the model's UVs are for the first"
# Every piece of the file's buffer is cut out, the texture's replaced, and all laid down again one after another, each on a 4-byte boundary. A piece is a buffer view, or what a view of the
# packed meshes says of its compressed data in the same buffer (`EXT_meshopt_compression`: the view itself is then the uncompressed fallback, in another buffer that has no data in the file).
pieces = []
for i, v in enumerate(views):
    if v.get("buffer", 0) == 0:
        pieces.append((v, i == target))
    ext = v.get("extensions", {}).get("EXT_meshopt_compression")
    if ext and ext.get("buffer", 0) == 0:
        pieces.append((ext, False))
pieces.sort(key=lambda p: p[0].get("byteOffset", 0))
out = bytearray()
for v, swap in pieces:
    raw = new if swap else blob[v.get("byteOffset", 0) : v.get("byteOffset", 0) + v["byteLength"]]
    out += b"\0" * (-len(out) % 4)
    v["byteOffset"] = len(out)
    v["byteLength"] = len(raw)
    out += raw
out += b"\0" * (-len(out) % 4)
meta["buffers"][0]["byteLength"] = len(out)
js = json.dumps(meta, separators=(",", ":")).encode()
js += b" " * (-len(js) % 4)
chunks[0][1], chunks[1][1] = js, bytes(out)
body = b"".join(struct.pack("<II", len(c), t) + c for t, c in chunks)
open(path + ".tmp", "wb").write(struct.pack("<4sII", b"glTF", 2, 12 + len(body)) + body)
os.replace(path + ".tmp", path)  # (whole or not at all)
print("swapped:", path, len(data), "->", 12 + len(body), "bytes; the coat is", len(new), "bytes")
