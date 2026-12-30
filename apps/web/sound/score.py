"""The music of the opening, written to the cues in src/film/timeline.ts.

    python score.py PARTS OUT.wav      PARTS holds the single sounds, see README.md

A beat is 0.3875 s, so that the petal lands on one beat (1.6 s), the name of the fest is combed in eight
beats later (4.7 s), and the black bars leave five beats after that (6.64 s).
"""

import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, sosfilt

RATE = 48000
SECONDS = 10.5
BEAT = 0.3875
LANDS, NAME, LEAVES = 1.6, 1.6 + 8 * BEAT, 1.6 + 13 * BEAT
NOTES = {n: i for i, n in enumerate("C C# D D# E F F# G G# A A# B".split())}
random = np.random.default_rng(2027)


def hertz(note: str) -> float:
    return 440 * 2 ** ((NOTES[note[:-1]] - 9) / 12 + int(note[-1]) - 4)


def seconds(length: float) -> np.ndarray:
    return np.arange(int(length * RATE)) / RATE


def band(x: np.ndarray, low: float | None = None, high: float | None = None) -> np.ndarray:
    if low:
        x = sosfilt(butter(2, low, "highpass", fs=RATE, output="sos"), x, axis=0)
    if high:
        x = sosfilt(butter(2, high, "lowpass", fs=RATE, output="sos"), x, axis=0)
    return x


class Mix:
    """Two tracks: what is heard as it is, and what is sent into the valley (the echo)."""

    def __init__(self) -> None:
        self.dry = np.zeros((int(SECONDS * RATE), 2))
        self.wet = np.zeros_like(self.dry)

    def put(self, x: np.ndarray, at: float, db: float = 0.0, pan: float = 0.0, echo: float = 0.0) -> None:
        start = max(0, int(at * RATE))
        x = x[: len(self.dry) - start]
        if x.ndim == 1:
            angle = (pan + 1) * np.pi / 4
            x = np.outer(x, [np.cos(angle) * 1.2, np.sin(angle) * 1.2])
        gain = 10 ** (db / 20)
        self.dry[start : start + len(x)] += x * gain
        self.wet[start : start + len(x)] += x * gain * echo


def tanpura(note: str, length: float = 4.0) -> np.ndarray:
    """A plucked string over a flat bridge: high partials that bloom a moment after the pluck."""
    t, root = seconds(length), hertz(note)
    out = np.zeros_like(t)
    for k in range(1, 26):
        if root * k > 7000:
            break
        bloom = 1 - 0.75 * np.exp(-t / (0.05 + 0.018 * k))
        fall = np.exp(-t * (0.55 + 0.045 * k))
        out += np.sin(2 * np.pi * root * k * (1 + 1e-4 * k) * t + random.uniform(0, 6)) * bloom * fall / k**0.85
    return out * np.minimum(1, t / 0.004) * 0.16


def strings(notes: list[str], length: float, open_to: tuple[float, float], rise: float) -> np.ndarray:
    """A slow, wide chord whose brightness opens up."""
    t = seconds(length)
    sides = []
    for _ in range(2):
        x = np.zeros_like(t)
        for note in notes:
            for detune in (-0.0035, 0.0012, 0.0041):
                sway = 1 + 0.0016 * np.sin(2 * np.pi * random.uniform(4.2, 5.4) * t + random.uniform(0, 6))
                phase = np.cumsum(hertz(note) * (1 + detune) * sway) / RATE + random.uniform()
                x += 2 * (phase % 1) - 1
        sides.append(x / len(notes) / 3)
    x = np.stack(sides, axis=1)
    dark, bright = band(x, 90, open_to[0]), band(x, 90, open_to[1])
    share = np.clip(t / length, 0, 1)[:, None] ** 1.6
    return (dark * (1 - share) + bright * share) * (np.clip(t / rise, 0, 1)[:, None] ** 1.5)


def boom(note: str = "D2", length: float = 1.6) -> np.ndarray:
    t = seconds(length)
    pitch = hertz(note) * (1 + 0.7 * np.exp(-t / 0.035))
    return np.sin(2 * np.pi * np.cumsum(pitch) / RATE) * np.exp(-t / 0.42) * np.minimum(1, t / 0.002)


def fade(x: np.ndarray, start: float = 0.01, end: float = 0.05) -> np.ndarray:
    ramp = np.minimum(1, seconds(len(x) / RATE)[: len(x)] / max(start, 1e-4))
    ramp = ramp * np.minimum(1, (len(x) - np.arange(len(x))) / RATE / end)
    return x * (ramp if x.ndim == 1 else ramp[:, None])


def shifted(x: np.ndarray, semitones: float) -> np.ndarray:
    """As on a tape: lower is also slower."""
    step = 2 ** (semitones / 12)
    at = np.arange(0, len(x) - 1, step)
    return np.interp(at, np.arange(len(x)), x)


def main(parts: Path, out: Path) -> None:
    def load(name: str) -> np.ndarray:
        x, rate = sf.read(parts / f"{name}.wav")
        assert rate == RATE, name
        x = x if x.ndim == 1 else x.mean(axis=1)
        return x / np.abs(x).max()

    mix = Mix()
    deep, sharp, middle = load("doum_3"), load("doum_1"), load("doum_4")
    # A phone has no bass. These overtones let it play the deep side all the same.
    deep = deep + 0.7 * band(np.tanh(deep * 7), 260, 2600)
    frame, floor, kick = load("frame_3"), load("floor_1"), load("kick")
    clap, shaker = load("clap1"), load("shaker_1")
    harps = {n: load(f"harp{n}") for n in ("D4", "A4", "D5", "A5")}

    def harp(note: str, at: float, db: float, pan: float = 0.0, echo: float = 0.5) -> None:
        near = min(harps, key=lambda n: abs(np.log2(hertz(note) / hertz(n))))
        mix.put(shifted(harps[near], 12 * np.log2(hertz(note) / hertz(near))), at, db, pan, echo)

    # Night. Crickets, a drone, and a petal that comes down in notes, faster and faster.
    night = load("crickets")[: int(1.75 * RATE)]
    mix.put(fade(night, 0.35, 0.16), 0, -25)
    for at, note in ((0.02, "A2"), (0.42, "D3"), (0.82, "D3"), (1.2, "D2")):
        mix.put(tanpura(note), at, -9, echo=0.3)
    for at, note, pan in ((0.3, "A5", 0.5), (0.58, "F#5", 0.3), (0.83, "E5", 0.1), (1.05, "D5", -0.1), (1.24, "B4", -0.2), (1.41, "A4", -0.3)):
        harp(note, at, -10, pan)
    gust = load("whoosh")
    mix.put(gust, LANDS - 0.53, -13, echo=0.3)

    # It lands, and light runs out over the valley.
    def strike(at: float, db: float) -> None:
        for x, level, echo in ((kick, -3, 0.1), (floor, -4, 0.25), (frame, -4, 0.3), (boom(), -5, 0.0)):
            mix.put(x, at, db + level, echo=echo)

    strike(LANDS, -1)
    build = strings(["D3", "A3", "D4", "A4"], NAME - 0.1 - LANDS, (500, 3200), 2.6)
    mix.put(fade(build, 0.05, 0.05), LANDS, -9, echo=0.35)
    birds = load("morning")
    mix.put(fade(birds[: int(4.4 * RATE)], 1.2, 1.2), 2.7, -25)
    mix.put(load("elephant"), 3.0, -17, -0.35, 0.9)

    def drum(at: float, stroke: str, db: float) -> None:
        if stroke == "D":
            mix.put(shifted(deep, -3), at, db, -0.12, 0.12)
            mix.put(frame, at, db - 7, -0.12, 0.12)
        elif stroke == "t":
            mix.put(shifted(sharp, -2), at, db - 3.5, 0.22, 0.15)
        elif stroke == "n":
            mix.put(middle, at, db - 3, 0.1, 0.12)

    # Sixteen steps make four beats. D is the deep side of the dhol, t the sharp side, n in between.
    walk, run = "D..tD.t.D..nD.tt", "D.ttD.tnD.tnDttt"
    step = BEAT / 4
    for i in range(32):
        at = LANDS + i * step
        if at > NAME - 0.11:
            break
        drum(at + random.uniform(-0.004, 0.004), (walk + run)[i], -12 + 6 * i / 31 + (1.5 if i % 4 == 0 else 0))
    for i in range(2, 16):
        mix.put(shaker, LANDS + i * BEAT / 2, -24 + i * 0.4, 0.35, 0.1)
    for i, note in enumerate(("D4", "F#4", "A4", "B4", "D5")):
        harp(note, LANDS + (3 + i) * BEAT, -10 + i * 0.6, 0.25 - 0.12 * i)

    # The name of the fest, combed into the sky.
    mix.put(load("sweep"), NAME - 0.3, -12, echo=0.3)
    strike(NAME, 1)
    mix.put(clap, NAME, -9, 0.2, 0.5)
    chord = strings(["D3", "A3", "D4", "F#4", "A4", "D5"], LEAVES - NAME + 0.1, (3000, 4200), 0.05)
    mix.put(fade(chord, 0.02, 0.12), NAME, -10, echo=0.4)
    for i in range(20):
        at = NAME + i * step
        drum(at + random.uniform(-0.004, 0.004), (run + "D.tt")[i], -5 + (1.5 if i % 4 == 0 else 0))
        if i % 8 == 4:
            mix.put(clap, at, -11, 0.2 if i % 16 == 4 else -0.2, 0.35)
        if i % 2 == 0:
            mix.put(shaker, at, -17, 0.35, 0.1)
    for beat, note in ((0, "D5"), (1, "A5"), (1.5, "B5"), (2, "A5"), (3, "F#5"), (3.5, "E5"), (4, "A5")):
        harp(note, NAME + beat * BEAT, -7, 0.15)

    # The bars leave, a comb scrapes the film off the page, and the last chord rings out over it.
    strike(LEAVES, 1)
    mix.put(clap, LEAVES, -8, 0, 0.6)
    last = strings(["D3", "A3", "D4", "F#4", "A4", "D5"], 3.4, (4200, 900), 0.03)
    mix.put(last * np.exp(-seconds(3.4) / 0.95)[: len(last), None], LEAVES, -10, echo=0.5)
    for i, note in enumerate(("D4", "A4", "D5", "F#5", "A5", "D6")):
        harp(note, LEAVES + 0.055 * i, -8, -0.3 + 0.12 * i, 0.7)
    mix.put(tanpura("D3"), LEAVES, -8, echo=0.3)
    mix.put(gust, 7.15 - 0.53, -10, echo=0.2)

    # The echo of a wide valley, then the master.
    t = seconds(2.4)
    valley = random.standard_normal((len(t), 2)) * np.exp(-t / 0.55)[:, None]
    valley = band(valley, 220, 4200)
    valley[: int(0.018 * RATE)] = 0
    valley /= np.sqrt((valley**2).sum(axis=0))
    echo = np.stack([fftconvolve(mix.wet[:, c], valley[:, c])[: len(mix.wet)] for c in (0, 1)], axis=1)
    x = band(mix.dry + echo * 0.9, 28)
    x = np.tanh(x / np.abs(x).max() * 1.9)
    tail = np.clip((SECONDS - seconds(SECONDS)) / 1.4, 0, 1)[: len(x), None]
    x = x * tail**1.5
    sf.write(out, x / np.abs(x).max() * 0.82, RATE)


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
