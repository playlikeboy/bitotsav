"""The small sounds of the site, packed into one file.

    python kit.py PARTS OUT.wav KIT.json      PARTS holds the single sounds, see README.md

KIT.json says where each sound starts and how long it is, in seconds.
"""

import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

from score import RATE, band, fade, shifted

# Silence between two sounds, because a player may start a few milliseconds early or late.
GAP = 0.12

# name: (part, where it starts in the part, how long it is, how loud its peak is)
KIT = {
    "tap": ("tap", 0.0, 0.07, 0.22),
    "on": ("on", 0.0, 0.24, 0.3),
    "off": ("off", 0.0, 0.21, 0.26),
    "good": ("star", 0.0, 0.79, 0.42),
    "bad": ("bad", 0.0, 0.58, 0.5),
    "news": ("notify", 0.0, 1.3, 0.45),
    "stamp": ("stamp", 0.0, 0.2, 0.85),
    "lights": ("lights", 0.0, 0.95, 0.5),
    "cheer": ("cheer", 0.35, 3.3, 0.5),
    "deep": (None, 0.0, 0.62, 0.95),
    "sharp": (None, 0.0, 0.3, 0.7),
}


def main(parts: Path, out: Path, index: Path) -> None:
    def load(name: str) -> np.ndarray:
        x, rate = sf.read(parts / f"{name}.wav")
        assert rate == RATE, name
        x = x if x.ndim == 1 else x.mean(axis=1)
        return x / np.abs(x).max()

    def dhol(is_deep: bool) -> np.ndarray:
        """Both sides of a dhol, from a hand drum tuned down."""
        if not is_deep:
            return shifted(load("doum_1"), -2)
        skin = load("doum_3")
        # A phone has no bass. These overtones let it play the deep side all the same.
        x = shifted(skin + 0.7 * band(np.tanh(skin * 7), 260, 2600), -3)
        body = load("frame_3")
        x[: len(body)] += 0.45 * body[: len(x)]
        return x

    made = {"deep": dhol(True), "sharp": dhol(False)}
    track, places, at = [np.zeros(int(GAP * RATE))], {}, GAP
    for name, (part, start, length, peak) in KIT.items():
        x = made[name] if part is None else load(part)
        x = x[int(start * RATE) : int((start + length) * RATE)]
        x = fade(x, 0.12 if start else 0.0005, min(0.7, len(x) / RATE * 0.45))
        places[name] = [round(at, 3), round(len(x) / RATE, 3)]
        track += [x / np.abs(x).max() * peak, np.zeros(int(GAP * RATE))]
        at += len(x) / RATE + GAP
    sf.write(out, np.concatenate(track), RATE)
    index.write_text(json.dumps(places, indent=2) + "\n")


if __name__ == "__main__":
    main(*map(Path, sys.argv[1:4]))
