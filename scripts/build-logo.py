"""Draws the Bitotsav logo and the palash flowers as plain shapes.

The letters come from Anek Devanagari. The two vowel signs that rise above the
line are replaced by palash petals, combed like a Khovar wall painting. Every
comb line is a real cut, so the shapes work on any background and in any
drawing program.

    pip install fonttools brotli uharfbuzz skia-pathops
    python scripts/build-logo.py

Writes apps/web/src/art/{logo,bloom}.ts and scripts/lockup.ts.
"""

import json
import math
from functools import reduce
from pathlib import Path as File

import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.svgLib.path import parse_path
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from pathops import LineCap, LineJoin, Path, PathOp, op

ROOT = File(__file__).resolve().parent.parent
ART = ROOT / "apps/web/src/art"
WORDMARK = ROOT / "scripts/fonts/wordmark.woff2"
LATIN = ROOT / "apps/web/src/fonts/anek-latin.woff2"

# Font units become tenths, and y points down. The line on top of the letters is at 121.
SCALE, BASELINE = 0.1, 250
VOWEL_SIGNS = {"uni093F", "uni094B"}

Point = tuple[float, float]
Spine = tuple[Point, Point, Point, Point]


def number(value: float) -> str:
    return f"{value:.1f}".rstrip("0").rstrip(".")


def shape(data: str) -> Path:
    path = Path()
    parse_path(data, path.getPen())
    path.simplify()
    return path


def data(path: Path) -> str:
    path.convertConicsToQuads()
    pen = SVGPathPen(None, ntos=number)
    path.draw(pen)
    return pen.getCommands()


def union(*paths: Path) -> Path:
    return reduce(lambda a, b: op(a, b, PathOp.UNION), paths)


def cut(path: Path, tool: Path) -> Path:
    return op(path, tool, PathOp.DIFFERENCE)


def outline(line: str, width: float) -> Path:
    path = Path()
    parse_path(line, path.getPen())
    path.stroke(width, LineCap.ROUND_CAP, LineJoin.ROUND_JOIN, 4)
    path.convertConicsToQuads()
    path.simplify()
    return path


# Petals


def along(spine: Spine, t: float) -> tuple[Point, Point]:
    """The point at t, and the direction square to the spine there."""
    u = 1 - t
    a, b, c, d = spine
    x, y = (u**3 * p + 3 * u * u * t * q + 3 * u * t * t * r + t**3 * s for p, q, r, s in zip(a, b, c, d))
    dx, dy = (3 * u * u * (q - p) + 6 * u * t * (r - q) + 3 * t * t * (s - r) for p, q, r, s in zip(a, b, c, d))
    size = math.hypot(dx, dy) or 1
    return (x, y), (-dy / size, dx / size)


def smooth(points: list[Point], first: str = "M") -> str:
    parts = [f"{first}{number(points[0][0])} {number(points[0][1])}"]
    for i in range(len(points) - 1):
        before, start, end, after = points[max(0, i - 1)], points[i], points[i + 1], points[min(len(points) - 1, i + 2)]
        curve = [start[0] + (end[0] - before[0]) / 6, start[1] + (end[1] - before[1]) / 6]
        curve += [end[0] - (after[0] - start[0]) / 6, end[1] - (after[1] - start[1]) / 6, *end]
        parts.append("C" + " ".join(number(value) for value in curve))
    return "".join(parts)


def petal(spine: Spine, width: float, foot: float, widest: float, teeth: int = 3) -> tuple[str, str]:
    """A claw along a spine, and the comb lines inside it. `foot` is the share of the width it starts with."""

    def reach(t: float) -> float:
        if t < widest:
            return width * (foot + (1 - foot) * math.sin(t / widest * math.pi / 2))
        rest = (t - widest) / (1 - widest)
        return width * math.cos(rest * math.pi / 2) ** 0.85 if rest < 1 else 0

    def side(share: float, steps: list[float]) -> list[Point]:
        points = []
        for t in steps:
            (x, y), (across, down) = along(spine, t)
            points.append((x + share * reach(t) * across, y + share * reach(t) * down))
        return points

    steps = [i / 8 for i in range(9)]
    edge = smooth(side(1, steps)) + smooth(side(-1, steps)[::-1], "L") + "Z"
    lines = ""
    for tooth in range(teeth):
        share = (tooth - (teeth - 1) / 2) / (teeth / 2 + 0.35)
        end = 0.86 - 0.16 * abs(share)
        lines += smooth(side(share, [0.1 + (end - 0.1) * i / 6 for i in range(7)]))
    return edge, lines


def flower(petals: list[tuple[str, str]], cup: str | None, gap: float, line: float) -> list[dict[str, str]]:
    """Petals from back to front. Each one is trimmed so none overlap and a gap shows between them."""
    fronts = [union(shape(edge), outline(edge, gap * 2)) for edge, _ in petals]
    cups = [union(shape(cup), outline(cup, gap * 2))] if cup else []
    drawn = []
    for index, (edge, lines) in enumerate(petals):
        whole = reduce(cut, [*fronts[index + 1 :], *cups], shape(edge))
        drawn.append({"combed": data(cut(whole, outline(lines, line))), "plain": data(whole)})
    return drawn


# Letters


def letters() -> str:
    font = TTFont(WORDMARK)
    font.flavor = None
    plain = ROOT / "scripts/fonts/.wordmark.ttf"
    font.save(plain)
    run = hb.Buffer()
    run.add_str("बिटोत्सव")
    run.guess_segment_properties()
    hb.shape(hb.Font(hb.Face(hb.Blob.from_file_path(str(plain)))), run)
    plain.unlink()
    glyphs, x, word = font.getGlyphSet(), 0, Path()
    for info, position in zip(run.glyph_infos, run.glyph_positions):
        name = font.getGlyphName(info.codepoint)
        pen = SVGPathPen(glyphs)
        glyphs[name].draw(pen)
        contours = [part + "Z" for part in pen.getCommands().split("Z") if part]
        if name in VOWEL_SIGNS:
            # Only the stem and the line stay. The petals take the place of the curl.
            contours = [part for part in contours if "V1119" in part or part.startswith("M625 1033")]
        parse_path("".join(contours), TransformPen(word.getPen(), (SCALE, 0, 0, -SCALE, x * SCALE, BASELINE)))
        x += position.x_advance
    word.simplify()
    return data(word)


def text(words: str, x: float, y: float, size: float, weight: int, stretch: int, track: float = 0, from_right: bool = False) -> str:
    font = instancer.instantiateVariableFont(TTFont(LATIN), {"wght": weight, "wdth": stretch})
    font.flavor = None
    plain = ROOT / "scripts/fonts/.latin.ttf"
    font.save(plain)
    run = hb.Buffer()
    run.add_str(words)
    run.guess_segment_properties()
    hb.shape(hb.Font(hb.Face(hb.Blob.from_file_path(str(plain)))), run)
    plain.unlink()
    scale = size / font["head"].unitsPerEm
    if from_right:
        x -= sum(position.x_advance for position in run.glyph_positions) * scale + track * (len(words) - 1)
    glyphs, path = font.getGlyphSet(), Path()
    for info, position in zip(run.glyph_infos, run.glyph_positions):
        glyphs[font.getGlyphName(info.codepoint)].draw(TransformPen(path.getPen(glyphSet=glyphs), (scale, 0, 0, -scale, x, y)))
        x += position.x_advance * scale + track
    path.simplify()
    return data(path)


def cup_on_line(x: float, left: float, right: float, height: float) -> str:
    """The dark, velvety cup a palash flower grows from, sitting on the letters' line."""
    y, wide = 123, right - left
    top = [number(y - height * share) for share in (0.6, 1, 1.05, 0.72, 1.12)]
    return (
        f"M{number(x + left)} {y}C{number(x + left - 3)} {top[0]} {number(x + left + 2)} {top[1]} {number(x + left + wide * 0.3)} {top[2]}"
        f"L{number(x + (left + right) / 2)} {top[3]}L{number(x + right - wide * 0.28)} {top[4]}"
        f"C{number(x + right)} {top[1]} {number(x + right + 3)} {top[0]} {number(x + right)} {y}Z"
    )


def on_letter(x: float, *points: Point) -> Spine:
    return tuple((x + px * SCALE, BASELINE - py * SCALE) for px, py in points)


def logo() -> tuple[dict, dict]:
    short_i, long_o = 0, 298.3
    left_cup, right_cup = cup_on_line(short_i, 9, 48, 19), cup_on_line(long_o, 10, 44, 17)
    left = [
        petal(on_letter(short_i, (170, 1330), (-420, 1850), (-160, 2560), (520, 2780)), 21, 0.4, 0.5),
        petal(on_letter(short_i, (250, 1330), (40, 2020), (520, 2520), (1240, 2420)), 21, 0.4, 0.48),
        petal(on_letter(short_i, (300, 1290), (230, 1900), (1100, 2280), (1690, 1440)), 23, 0.6, 0.45),
    ]
    right = [
        petal(on_letter(long_o, (360, 1330), (660, 1840), (400, 2360), (-140, 2520)), 18, 0.4, 0.48),
        petal(on_letter(long_o, (280, 1290), (260, 1790), (-220, 2060), (-720, 1790)), 20, 0.65, 0.42),
    ]
    word = union(shape(letters()), shape(left_cup), shape(right_cup))
    first_letter = op(word, shape("M-20 90H194.8V300H-20Z"), PathOp.INTERSECTION)
    mark = {
        "WORD": data(word),
        "YEAR": text("2027", 697, 112, 118, 800, 78, track=-2, from_right=True),
        "LEFT_PETALS": flower(left, left_cup, 2.4, 2.4),
        "RIGHT_PETALS": flower(right, right_cup, 2.4, 2.4),
    }
    lockup = {
        "FIRST_LETTER": data(first_letter),
        "LATIN_NAME": text("Bitotsav", 8, 296, 44, 750, 90),
        "PLACE": text("BIT Mesra, Ranchi", 692, 296, 44, 500, 90, from_right=True),
    }
    return mark, lockup


STALK = "M46.6 100C46.8 95 47 92 47.4 88H52.6C52.8 92 53 96 52.8 100Z"
OPEN_CUP = "M38 78C36.5 84 41 91 50 91C59 91 63.5 84 62 78C61 74 58 71.5 55 71L50 75.5L45 71C42 71.5 39 74 38 78Z"
SHUT_CUP = "M37 74C35.5 83 41 91 50 91C59 91 64.5 83 63 74C62 66 58 60 54.5 57L50 64L45.5 57C42 60 38 66 37 74Z"


def bloom(cup: str, petals: list[tuple[str, str]]) -> dict:
    return {"petals": flower(petals, cup, 1.3, 1.4), "cup": data(union(shape(cup), shape(STALK)))}


def blooms() -> dict:
    bud = bloom(
        SHUT_CUP,
        [
            petal(((46, 70), (34, 52), (40, 30), (62, 22)), 9.5, 0.6, 0.45, 2),
            petal(((52, 70), (48, 54), (58, 42), (76, 40)), 8, 0.6, 0.45, 2),
        ],
    )
    flowering = bloom(
        OPEN_CUP,
        [
            petal(((46, 78), (14, 62), (16, 26), (50, 12)), 11, 0.35, 0.5),
            petal(((48.5, 78), (36, 46), (54, 20), (88, 22)), 11, 0.35, 0.48),
            petal(((52, 78), (50, 48), (74, 38), (94, 66)), 11, 0.45, 0.45),
        ],
    )
    blaze = bloom(
        OPEN_CUP,
        [
            petal(((44, 80), (10, 84), (-6, 58), (8, 34)), 10.5, 0.35, 0.5),
            petal(((46, 79), (8, 58), (12, 20), (44, -2)), 11.5, 0.35, 0.5),
            petal(((48.5, 78), (28, 40), (48, 4), (84, 2)), 11.5, 0.35, 0.48),
            petal(((51, 78), (40, 44), (66, 16), (103, 34)), 11.5, 0.35, 0.48),
            petal(((54, 79), (58, 52), (84, 48), (98, 78)), 10.5, 0.45, 0.45),
        ],
    )
    fallen = flower([petal(((4, 34), (30, 32), (62, 22), (95, 2)), 14, 0.15, 0.38)], None, 1.3, 1.6)
    return {"STAGES": {"bud": bud, "bloom": flowering, "blaze": blaze}, "FALLEN": fallen[0]}


def write(target: File, about: str, values: dict, types: dict[str, str], imports: str = "") -> None:
    lines = ["// Made by scripts/build-logo.py. Do not edit by hand.", *([imports] if imports else []), "", about]
    lines += [f"export const {key}: {types.get(key, 'string')} = {json.dumps(value)};" for key, value in values.items()]
    target.write_text("\n".join(lines) + "\n")


def main() -> None:
    mark, lockup = logo()
    petal_type = "/** Shapes that never overlap. `plain` has no comb lines, for small sizes. */\nexport interface Petal {\n  combed: string;\n  plain: string;\n}\n"
    write(ART / "logo.ts", petal_type, mark, {"LEFT_PETALS": "readonly Petal[]", "RIGHT_PETALS": "readonly Petal[]"})
    write(ROOT / "scripts/lockup.ts", "/** Extra pieces for icons, posters and downloads. The site itself does not load these. */", lockup, {})
    write(
        ART / "bloom.ts",
        '/** One flower for each day of the fest. */\nexport type Stage = "bud" | "bloom" | "blaze";\n',
        blooms(),
        {"STAGES": "Readonly<Record<Stage, { petals: readonly Petal[]; cup: string }>>", "FALLEN": "Petal"},
        'import type { Petal } from "./logo.ts";',
    )


if __name__ == "__main__":
    main()
