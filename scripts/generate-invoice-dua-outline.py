#!/usr/bin/env python3
"""
Generate the vector outline of the du'a at the foot of an invoice PDF (card #650).

jsPDF cannot shape Arabic: it has no joining forms, ligatures or mark
positioning, so the harakat (tashkeel) of the du'a would be lost or misplaced.
This script shapes the du'a once with HarfBuzz and writes the glyph outlines as
one path in font units (y up). The server renderer draws that path in the
organization's colour, so the PDF shows exactly the text of the invoice page,
with every mark, as sharp vector shapes.

Font: Noto Naskh Arabic Regular (SIL Open Font License 1.1), download from
https://github.com/notofonts/arabic/releases or fonts.google.com. The outlines
are part of the generated JSON, so the font file itself is not in the repo.

Usage (run from the repo root):

    uv run --no-project --with uharfbuzz --with fonttools \\
      python3 scripts/generate-invoice-dua-outline.py --font /path/to/NotoNaskhArabic-Regular.ttf

Keep DUA_TEXT equal to the du'a in
src/app/dashboard/organisator/boekingen/[id]/invoice/page.tsx.
"""

import argparse
import json
from pathlib import Path

import uharfbuzz as hb
from fontTools.pens.basePen import BasePen
from fontTools.ttLib import TTFont

DUA_TEXT = "اللَّهُمَّ تَقَبَّلْ عُمْرَتَكُم وَاسْتَجِب دُعَاءَكُم"
OUTPUT = Path("src/lib/services/invoice/invoice-pdf-dua-outline.json")


class PathCommandPen(BasePen):
    """Records M/L/C/Z commands; quadratic curves arrive as cubics (BasePen)."""

    def __init__(self, glyph_set, offset_x, offset_y):
        super().__init__(glyph_set)
        self.offset_x = offset_x
        self.offset_y = offset_y
        self.commands = []

    def _point(self, point):
        return [round(point[0] + self.offset_x), round(point[1] + self.offset_y)]

    def _moveTo(self, point):
        self.commands.append(["M", *self._point(point)])

    def _lineTo(self, point):
        self.commands.append(["L", *self._point(point)])

    def _curveToOne(self, first, second, end):
        self.commands.append(["C", *self._point(first), *self._point(second), *self._point(end)])

    def _closePath(self):
        self.commands.append(["Z"])


def shape(font_path):
    blob = hb.Blob.from_file_path(str(font_path))
    font = hb.Font(hb.Face(blob))
    buffer = hb.Buffer()
    buffer.add_str(DUA_TEXT)
    buffer.guess_segment_properties()
    hb.shape(font, buffer)
    return buffer.glyph_infos, buffer.glyph_positions


def outline(font_path):
    tt_font = TTFont(str(font_path))
    glyph_set = tt_font.getGlyphSet()
    glyph_order = tt_font.getGlyphOrder()
    infos, positions = shape(font_path)
    commands = []
    pen_x = 0
    for info, position in zip(infos, positions):
        pen = PathCommandPen(glyph_set, pen_x + position.x_offset, position.y_offset)
        glyph_set[glyph_order[info.codepoint]].draw(pen)
        commands.extend(pen.commands)
        pen_x += position.x_advance
    return tt_font, commands, pen_x


def ink_box(commands):
    xs = [value for command in commands for value in command[1::2]]
    ys = [value for command in commands for value in command[2::2]]
    return [min(xs), min(ys), max(xs), max(ys)]


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--font", required=True, type=Path)
    arguments = parser.parse_args()
    tt_font, commands, advance = outline(arguments.font)
    result = {
        "text": DUA_TEXT,
        "font": tt_font["name"].getDebugName(4),
        "unitsPerEm": tt_font["head"].unitsPerEm,
        "advance": advance,
        "inkBox": ink_box(commands),
        "path": " ".join(" ".join(str(part) for part in command) for command in commands),
    }
    OUTPUT.write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"wrote {OUTPUT} ({len(commands)} commands)")


if __name__ == "__main__":
    main()
