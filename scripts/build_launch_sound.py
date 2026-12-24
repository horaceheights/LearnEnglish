"""The launch sound: one finished track per studied language.

Each track is the sound of every element of the launch screen (drawn here, in C major),
"Welcome to Neoglot!" in the language the learner studies, and "Hello! Hola! Hallo! Bonjour!"
spoken as the words turn on screen. The moments come from the launch screen's timeline
(mobile/src/launchTimeline.ts); mobile/tests/first-impression.test.cjs keeps the two equal.

    python scripts/build_launch_sound.py mix      writes mobile/assets/launch/sound/launch-<lang>-v1.mp3
    python scripts/build_launch_sound.py record   asks ElevenLabs for new takes (ELEVENLABS_API_KEY in backend/.env)

The voice is Jessica (an ElevenLabs premade voice, "Playful, Bright, Warm"), model eleven_v4,
tag "[excited and playful]". The takes in mobile/assets/brand-source/launch-voice/ were chosen
from three seeds each. ElevenLabs does not promise the same take for the same seed, so after
a new recording listen again and check the word count that `mix` reports.

Needs numpy, scipy and av (PyAV, which brings the MP3 reader, writer and the tempo filter).
"""
from __future__ import annotations

import sys
from fractions import Fraction
from pathlib import Path

import av
import numpy as np
from scipy.signal import butter, sosfilt

ROOT = Path(__file__).resolve().parents[1]
TAKES = ROOT / "mobile/assets/brand-source/launch-voice"
OUT = ROOT / "mobile/assets/launch/sound"
RATE = 44100

# Kept equal to mobile/src/launchTimeline.ts (milliseconds from the first frame of the opening).
TIMELINE = {"bubbleLeft": 0, "bubbleRight": 90, "lens": 620, "welcome": 720, "name": 1560, "wave": 1760, "tagline": 2100, "greeting": 2480, "status": 4600, "end": 5000}
SPOKEN_GREETING_MS = 600
SOUND_AT_MS = 400
SETTLE_MS = 300

VOICE_ID = "cgSgspJ2msm6clMCkdW9"  # Jessica
VOICE_MODEL = "eleven_v4"
VOICE_TAG = "[excited and playful]"
WELCOME = {  # language: (text, seed of the chosen take)
    "en": ("Welcome to Neoglot!", 1103),
    "es": ("¡Bienvenidos a Neoglot!", 1101),
    "de": ("Willkommen bei Neoglot!", 1101),
    "fr": ("Bienvenue sur Neoglot !", 1102),
    "it": ("Benvenuti su Neoglot!", 1102),
    "pt": ("Bem-vindos ao Neoglot!", 1103),
}
HELLOS = ("Hello! Hola! Hallo! Bonjour!", 1101)  # the first four words of GREETINGS, in screen order

# The takes are drawn out; the launch is brisk. The pitch stays as recorded.
TEMPO = 1.12
VOICE_LEVEL = 0.14  # loudness (RMS) of the spoken parts, about -17 dB like the dictation invitation

C5, E5, G5, A5, C6, D6, E6, G6, C7 = 523.25, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98, 2093.0


# ---------------------------------------------------------------- reading and writing

def read(path: Path) -> np.ndarray:
    with av.open(str(path)) as container:
        stream = container.streams.audio[0]
        if stream.rate != RATE:
            raise SystemExit(f"{path.name}: expected {RATE} Hz")
        chunks = []
        for frame in container.decode(stream):
            data = frame.to_ndarray()
            if data.dtype.kind == "i":
                data = data.astype(np.float32) / np.iinfo(data.dtype).max
            chunks.append(data.astype(np.float32))
    return np.concatenate(chunks, axis=1).mean(axis=0)


def frames(samples: np.ndarray, size: int = 1152):
    pcm = np.clip(samples, -1, 1).astype(np.float32)
    for start in range(0, len(pcm), size):
        frame = av.AudioFrame.from_ndarray(pcm[None, start:start + size], format="fltp", layout="mono")
        frame.sample_rate = RATE
        frame.pts = start
        frame.time_base = Fraction(1, RATE)
        yield frame


def write(path: Path, samples: np.ndarray) -> None:
    with av.open(str(path), "w", format="mp3") as container:
        stream = container.add_stream("libmp3lame", rate=RATE)
        stream.bit_rate = 128000
        stream.layout = "mono"
        for frame in frames(samples):
            container.mux(stream.encode(frame))
        container.mux(stream.encode(None))


def faster(samples: np.ndarray, tempo: float) -> np.ndarray:
    """The same voice at the same pitch, `tempo` times quicker."""
    graph = av.filter.Graph()
    source = graph.add_abuffer(format="fltp", sample_rate=RATE, layout="mono", time_base=Fraction(1, RATE))
    stretch = graph.add("atempo", f"{tempo}")
    sink = graph.add("abuffersink")
    source.link_to(stretch)
    stretch.link_to(sink)
    graph.configure()
    out = []

    def drain():
        while True:
            try:
                out.append(sink.pull().to_ndarray()[0])
            except (av.error.BlockingIOError, av.error.EOFError):
                return

    for frame in frames(samples):
        source.push(frame)
        drain()
    source.push(None)
    drain()
    return np.concatenate(out).astype(np.float32)


# ---------------------------------------------------------------- the voice

def loudness(samples: np.ndarray, window: float = 0.005) -> np.ndarray:
    """Level of each 5 ms, in dB under the loudest one."""
    size = int(window * RATE)
    count = len(samples) // size
    rms = np.sqrt((samples[:count * size].reshape(count, size) ** 2).mean(axis=1))
    return 20 * np.log10(rms / rms.max() + 1e-6)


def fade(samples: np.ndarray, start_ms: float, end_ms: float) -> np.ndarray:
    out = samples.copy()
    a, b = int(start_ms * RATE / 1000), int(end_ms * RATE / 1000)
    if a:
        out[:a] *= np.linspace(0, 1, a) ** 2
    if b:
        out[-b:] *= np.linspace(1, 0, b) ** 2
    return out


def spoken(samples: np.ndarray) -> np.ndarray:
    """Rumble off, then every spoken part at the same loudness."""
    clean = sosfilt(butter(2, 90, "highpass", fs=RATE, output="sos"), samples).astype(np.float32)
    active = clean[np.abs(clean) > 0.02 * np.abs(clean).max()]
    return clean * (VOICE_LEVEL / np.sqrt((active ** 2).mean()))


def islands(samples: np.ndarray, floor: float = -36, gap: float = 0.06) -> list[tuple[int, int]]:
    """The stretches of sound, as sample ranges; a pause shorter than `gap` does not split a word."""
    level = loudness(samples)
    size = int(0.005 * RATE)
    found: list[list[int]] = []
    for index in np.where(level > floor)[0]:
        if found and index - found[-1][1] <= gap / 0.005:
            found[-1][1] = int(index)
        else:
            found.append([int(index), int(index)])
    return [(max(0, a * size - size), (b + 1) * size) for a, b in found if (b - a) * 0.005 > 0.08]


def welcome(language: str) -> np.ndarray:
    take = read(TAKES / f"welcome-{language}.mp3")
    parts = islands(take, gap=0.2)
    line = take[parts[0][0]:parts[-1][1]]
    return spoken(faster(fade(line, 10, 60), TEMPO))


def hellos() -> list[np.ndarray]:
    take = read(TAKES / "hellos.mp3")
    parts = islands(take)
    if len(parts) != 4:
        raise SystemExit(f"hellos.mp3: expected four words, found {len(parts)}")
    whole = spoken(take)
    words = []
    for number, (start, end) in enumerate(parts):
        word = whole[start:end]
        if number < 3:
            # A word that rings on would run into the next one: stop it where it has grown quiet.
            level = loudness(word)
            word = word[:(int(np.where(level > -24)[0][-1]) + 1) * int(0.005 * RATE)]
        word = faster(fade(word, 5, 70 if number < 3 else 40), TEMPO)
        if number < 3 and len(word) / RATE * 1000 > SPOKEN_GREETING_MS - 10:
            raise SystemExit(f"hello {number + 1} is {len(word) / RATE * 1000:.0f} ms, too long for a {SPOKEN_GREETING_MS} ms turn")
        words.append(word)
    return words


# ---------------------------------------------------------------- the element sounds

def clock(seconds: float) -> np.ndarray:
    return np.arange(int(seconds * RATE)) / RATE


def pop(pitch: float) -> np.ndarray:
    """A soft bubble pop: a short note that slides up as it fades."""
    t = clock(0.2)
    slide = pitch * (1 + 1.15 * (1 - np.exp(-t / 0.02)))
    phase = 2 * np.pi * np.cumsum(slide) / RATE
    body = np.sin(phase) + 0.15 * np.sin(2 * phase)
    return (body * (1 - np.exp(-t / 0.002)) * np.exp(-t / 0.045)).astype(np.float32)


def struck(pitch: float, ring: float, overtones: tuple[tuple[float, float, float], ...]) -> np.ndarray:
    """A struck bar: the note and its overtones, each fading at its own speed."""
    t = clock(ring * 6)
    body = sum(level * np.sin(2 * np.pi * pitch * ratio * t) * np.exp(-t / (ring * life)) for ratio, level, life in overtones)
    return (body * (1 - np.exp(-t / 0.0015))).astype(np.float32)


def mallet(pitch: float, ring: float = 0.2) -> np.ndarray:  # a wooden bar, like a marimba
    return struck(pitch, ring, ((1, 1, 1), (4, 0.22, 0.25), (10, 0.05, 0.1)))


def bell(pitch: float, ring: float = 0.4) -> np.ndarray:  # a metal bar, like a glockenspiel
    return struck(pitch, ring, ((1, 1, 1), (2.756, 0.3, 0.36), (5.404, 0.12, 0.16)))


def breath() -> np.ndarray:
    """A soft rush of air for the line of text."""
    noise = np.random.default_rng(7).standard_normal(int(0.42 * RATE))
    air = sosfilt(butter(2, (2000, 6000), "bandpass", fs=RATE, output="sos"), noise)
    return (air / np.abs(air).max() * np.hanning(len(air))).astype(np.float32)


def element_sounds() -> list[tuple[float, np.ndarray, float]]:
    """(moment in ms, sound, level) for everything but the welcome."""
    at = TIMELINE
    sounds = [
        # The bubbles pop as they settle into place: the left one lower, the right one higher.
        (at["bubbleLeft"] + 410, pop(392.0), 0.22),
        (at["bubbleRight"] + 440, pop(523.25), 0.20),
        # The three dots: one bright bell. The welcome follows, once the bubbles and the dots have sounded.
        (at["lens"] + 40, bell(E6), 0.15),
        # The name: a soft chord under the voice saying it.
        (at["name"] + 10, mallet(C5, 0.45), 0.055),
        (at["name"] + 22, mallet(E5, 0.45), 0.05),
        (at["name"] + 34, mallet(G5, 0.45), 0.05),
        # The line of text: air.
        (at["tagline"], breath(), 0.022),
    ]
    # The sound wave draws itself: five quick notes going up.
    for step, pitch in enumerate((G5, A5, C6, D6, E6)):
        sounds.append((at["wave"] + 20 + 62 * step, mallet(pitch, 0.16), 0.05 + 0.006 * step))
    # Each hello gets one note of the chord, and the last one a sparkle to close.
    for turn, pitch in enumerate((C5, E5, G5, C6)):
        sounds.append((at["greeting"] + SPOKEN_GREETING_MS * turn + 10, mallet(pitch, 0.22), 0.045))
    for step, pitch in enumerate((C6, E6, G6, C7)):
        sounds.append((at["greeting"] + SPOKEN_GREETING_MS * 3 + 300 + 55 * step, bell(pitch, 0.3), 0.06))
    return sounds


# ---------------------------------------------------------------- the track

def track(language: str, greeting_words: list[np.ndarray]) -> np.ndarray:
    length = int((TIMELINE["end"] + SETTLE_MS - SOUND_AT_MS) * RATE / 1000)
    mix = np.zeros(length, dtype=np.float32)

    def place(moment_ms: float, sound: np.ndarray, level: float = 1.0) -> None:
        start = int((moment_ms - SOUND_AT_MS) * RATE / 1000)
        if start < 0:
            raise SystemExit(f"a sound at {moment_ms} ms would start before the track ({SOUND_AT_MS} ms)")
        end = min(length, start + len(sound))
        mix[start:end] += sound[:end - start] * level

    for moment, sound, level in element_sounds():
        place(moment, sound, level)
    line = welcome(language)
    line_end = TIMELINE["welcome"] + len(line) / RATE * 1000
    if line_end > TIMELINE["greeting"]:
        raise SystemExit(f"{language}: the welcome ends at {line_end:.0f} ms, after the first hello ({TIMELINE['greeting']} ms)")
    place(TIMELINE["welcome"], line)
    for turn, word in enumerate(greeting_words):
        place(TIMELINE["greeting"] + SPOKEN_GREETING_MS * turn + 20, word)
    mix = fade(mix, 0, 150)
    peak = np.abs(mix).max()
    if peak > 0.84:  # leave 1.5 dB of room
        mix *= 0.84 / peak
    print(f"{language}: welcome {TIMELINE['welcome']}-{line_end:.0f} ms, track {length / RATE:.2f} s, peak {20 * np.log10(np.abs(mix).max()):.1f} dB")
    return mix


def mix() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    words = hellos()
    print("hellos:", ", ".join(f"{len(word) / RATE * 1000:.0f} ms" for word in words))
    for language in WELCOME:
        write(OUT / f"launch-{language}-v1.mp3", track(language, words))


def record() -> None:
    import requests

    key = next(line.split("=", 1)[1].strip().strip("\"'") for line in (ROOT / "backend/.env").read_text(encoding="utf-8").splitlines()
               if line.startswith("ELEVENLABS_API_KEY="))
    TAKES.mkdir(parents=True, exist_ok=True)
    for name, (text, seed) in {**{f"welcome-{language}": line for language, line in WELCOME.items()}, "hellos": HELLOS}.items():
        response = requests.post(
            f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE_ID}",
            params={"output_format": "mp3_44100_128"},
            json={"text": f"{VOICE_TAG} {text}", "model_id": VOICE_MODEL, "seed": seed,
                  "voice_settings": {"stability": 0.5, "similarity_boost": 0.8, "use_speaker_boost": True}},
            headers={"xi-api-key": key, "Accept": "audio/mpeg"},
            timeout=120,
        )
        response.raise_for_status()
        (TAKES / f"{name}.mp3").write_bytes(response.content)
        print("recorded", name)


if __name__ == "__main__":
    command = sys.argv[1] if len(sys.argv) > 1 else ""
    if command not in ("mix", "record"):
        raise SystemExit(__doc__)
    record() if command == "record" else mix()
