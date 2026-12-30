"""Turns DotGothic16 into 16 by 16 dots, so that every browser shows exactly the same letters.

    pip install fonttools numpy
    python scripts/dots.py DotGothic16-Regular.ttf     (from https://github.com/google/fonts, ofl/dotgothic16)

Writes font/dots.bin, compressed: how many characters there are, their codes (the top bit marks the wide ones),
and then 16 rows for each, one byte per row or two for the wide ones.
"""
import struct, sys, zlib
from pathlib import Path
import numpy as np
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.ttLib import TTFont

STEP, X0, Y0 = 61.8, 3.7, 9.6  # where the middle of each dot is, in units of the font
font = TTFont(sys.argv[1])
glyphs, widths = font.getGlyphSet(), font['hmtx']


def dots(name, wide):
    pen = DecomposingRecordingPen(glyphs)
    glyphs[name].draw(pen)
    edges, start, last = [], None, None
    for kind, points in pen.value:
        if kind == 'moveTo':
            start = last = points[0]
        elif kind == 'closePath':
            edges.append((last, start))
        else:  # there are only straight lines in this font; curves are taken by their ends
            edges.append((last, points[-1]))
            last = points[-1]
    # shapes with an even number of dots across sit half a dot to the right
    turn = np.exp(2j * np.pi * (np.array([a[0] for a, _ in edges] or [X0 + STEP / 2]) - X0 - STEP / 2) / STEP).sum()
    x = X0 + STEP * (np.arange(16 if wide else 8) + (0.5 if turn.real < 0 else 0))
    y = Y0 + STEP * np.arange(13, -3, -1)
    winding = np.zeros((16, len(x)), int)
    for (ax, ay), (bx, by) in edges:
        if ay == by:
            continue
        rows = (y >= min(ay, by)) & (y < max(ay, by))
        cross = ax + (y - ay) * (bx - ax) / (by - ay)
        winding += np.where(rows[:, None] & (cross[:, None] > x[None, :]), 1 if by > ay else -1, 0)
    return np.packbits(winding != 0, axis=1).tobytes()


codes, body = [], b''
for code, name in sorted(font.getBestCmap().items()):
    wide = widths[name][0] > 750
    codes.append(code | (wide << 31))
    body += dots(name, wide)
data = struct.pack(f'<I{len(codes)}I', len(codes), *codes) + body
out = Path(__file__).parent.parent / 'font' / 'dots.bin'
packer = zlib.compressobj(9, zlib.DEFLATED, 15)
out.write_bytes(packer.compress(data) + packer.flush())
print(len(codes), 'characters,', out.stat().st_size // 1024, 'KB')
