"""Pack the 16, 32 and 48 px favicon PNGs (from raster.mjs) into favicon.ico files.

Usage: python3 ico.py   (standard library only)
Each size is stored as a PNG inside the ICO container, which every current browser reads.
"""
import os
import struct

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(os.path.dirname(HERE)))
SIZES = (16, 32, 48)


def ico(pngs):
    """An ICO file from (size, png bytes) pairs: a 6-byte header, one 16-byte entry each, the data."""
    header = struct.pack("<HHH", 0, 1, len(pngs))
    offset = len(header) + 16 * len(pngs)
    entries, data = b"", b""
    for size, png in pngs:
        # Width and height are one byte each (0 would mean 256); 1 plane, 32 bits per pixel.
        entries += struct.pack("<BBBBHHII", size, size, 0, 0, 1, 32, len(png), offset + len(data))
        data += png
    return header + entries + data


pngs = [(s, open(os.path.join(HERE, f"out/favicon-{s}.png"), "rb").read()) for s in SIZES]
for target in (os.path.join(HERE, "../icons/favicon.ico"), os.path.join(REPO, "apps/portal/app/favicon.ico")):
    with open(target, "wb") as f:
        f.write(ico(pngs))
    print(os.path.relpath(target, REPO), os.path.getsize(target), "bytes")
