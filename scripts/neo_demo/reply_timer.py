"""Reply timing for the bridged voices, measured the same way for each of them.

The delay is the time from the end of the learner's speech to Neo's first sound, as the learner
hears it, so it includes each voice's own pause detection. ElevenLabs reports the same measure as
`convai_ttf_audio_since_silence`, which makes the four voices comparable.
"""
from __future__ import annotations

import base64
import statistics
import time

from hybrid_voice import BYTES_PER_SECOND, loudness

MIN_SPEECH_SECONDS = 0.3  # shorter sounds are clicks or coughs, not an answer
ECHO_SECONDS = 0.3        # Neo's voice can leak into the microphone just after he stops


class ReplyTimer:
    def __init__(self, clock=time.monotonic):
        self.clock = clock
        self.floor = 300.0
        self.speech = 0.0          # seconds of learner speech since Neo last spoke
        self.last_voice = None     # when the learner's last loud piece of sound ended
        self.playing_until = 0.0   # when Neo's queued sound finishes playing
        self.delays: list[float] = []

    def heard(self, message: dict) -> None:
        """A message from the page; only microphone audio matters."""
        chunk = message.get("user_audio_chunk")
        if not chunk:
            return
        now = self.clock()
        if now < self.playing_until + ECHO_SECONDS:
            return  # Neo is talking: this is his echo or an interruption, not an answer to time
        pcm = base64.b64decode(chunk)
        level, seconds = loudness(pcm), len(pcm) / BYTES_PER_SECOND
        if level > max(500.0, self.floor * 3.5):
            self.speech += seconds
            self.last_voice = now
        else:
            self.floor = self.floor * 0.95 + level * 0.05

    def spoke(self, message: dict) -> float | None:
        """A message to the page; returns the delay when it is the first sound of a reply."""
        if message.get("type") != "audio":
            return None
        now = self.clock()
        pcm_bytes = len(message["audio_event"]["audio_base_64"]) * 3 // 4
        delay = None
        if now >= self.playing_until and self.speech >= MIN_SPEECH_SECONDS and self.last_voice is not None:
            delay = round(now - self.last_voice, 2)
            self.delays.append(delay)
        if delay is not None or now >= self.playing_until:
            self.speech, self.last_voice = 0.0, None
        self.playing_until = max(self.playing_until, now) + pcm_bytes / BYTES_PER_SECOND
        return delay

    def summary(self) -> str:
        if not self.delays:
            return "TIMING: no timed replies"
        return (f"TIMING: {len(self.delays)} replies, median {statistics.median(self.delays):.2f} s, "
                f"fastest {min(self.delays):.2f} s, slowest {max(self.delays):.2f} s "
                "(end of your speech to Neo's first sound)")
