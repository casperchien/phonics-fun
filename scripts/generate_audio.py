#!/usr/bin/env python3
"""Generate natural spoken audio with Microsoft neural voices."""

import asyncio
import sys
from pathlib import Path

import edge_tts

ROOT = Path(__file__).resolve().parents[1]
WORDS_DIR = ROOT / "audio" / "words"
SOUNDS_DIR = ROOT / "audio" / "sounds"
PHRASES_DIR = ROOT / "audio" / "phrases"
SFX_DIR = ROOT / "audio" / "sfx"

VOICE = "en-US-AvaNeural"
RATE = "-12%"
PITCH = "+4Hz"

WORDS = [
    "cat", "hat", "bat", "mat", "pan", "man", "map", "tap", "bag", "sad",
    "pen", "hen", "ten", "bed", "red", "wet", "net", "pet", "leg", "jet",
    "pig", "dig", "big", "sit", "pin", "tin", "lip", "zip", "kid", "win",
    "dog", "fog", "hop", "top", "pot", "hot", "mop", "pop", "log", "box",
    "cup", "pup", "bus", "sun", "run", "bug", "hug", "mud", "fun", "cut",
    "hand", "clap", "flag", "sand", "lamp", "crab",
    "nest", "tent", "sled", "help", "desk", "belt",
    "milk", "fish", "swim", "ship", "gift", "drip",
    "frog", "stop", "drop", "sock", "pond", "spot",
    "jump", "duck", "bump", "drum", "hunt", "plus",
    "stamp", "plant", "grass", "snack", "crash", "black",
    "dress", "smell", "spend", "fresh", "blend", "shell",
    "drink", "brick", "print", "swing", "stick", "bring",
    "clock", "frost", "stomp", "block", "chomp", "blond",
    "truck", "crush", "stump", "brush", "plump", "grunt",
]

# Isolated phonics sounds (not letter names): "deh" "o" "geh" … dog
LETTER_SOUNDS = {
    "a": "a",
    "b": "beh",
    "c": "keh",
    "d": "deh",
    "e": "eh",
    "f": "fff",
    "g": "geh",
    "h": "huh",
    "i": "ih",
    "j": "jeh",
    "k": "keh",
    "l": "lll",
    "m": "mmm",
    "n": "nnn",
    "o": "o",
    "p": "peh",
    "q": "kwuh",
    "r": "rrr",
    "s": "sss",
    "t": "teh",
    "u": "uh",
    "v": "vvv",
    "w": "weh",
    "x": "ks",
    "y": "yeh",
    "z": "zzz",
}
SOUND_RATE = "-22%"
SOUND_PITCH = "+2Hz"

PHRASES = {
    "you-did-it": "You did it! Great spelling!",
    "great-job": "Great job!",
    "superstar": "Wow! You are a spelling superstar!",
    "nice-work": "Nice work! Let's play again!",
    "keep-trying": "Good try! Practice makes you stronger!",
}

SFX = {
    "wrong": ("Uh-oh.", "+4%", "+0Hz"),
    "yay": ("Yay!", "+12%", "+10Hz"),
}


async def save_audio(text, path, retries=4, rate=RATE, pitch=PITCH):
    path.parent.mkdir(parents=True, exist_ok=True)
    last_error = None
    for attempt in range(retries):
        try:
            communicate = edge_tts.Communicate(text, VOICE, rate=rate, pitch=pitch)
            await communicate.save(str(path))
            print(f"saved {path.relative_to(ROOT)} ({path.stat().st_size} bytes)")
            return
        except Exception as error:  # noqa: BLE001
            last_error = error
            wait = 1.5 * (attempt + 1)
            print(f"retry {attempt + 1} for {path.name}: {error}")
            await asyncio.sleep(wait)
    raise last_error


async def main():
    jobs = []
    for word in WORDS:
        path = WORDS_DIR / f"{word}.mp3"
        if path.exists() and path.stat().st_size > 0:
            continue
        jobs.append((word, path, RATE, PITCH))
    for letter, spoken in LETTER_SOUNDS.items():
        path = SOUNDS_DIR / f"{letter}.mp3"
        if path.exists():
            continue
        jobs.append((spoken, path, SOUND_RATE, SOUND_PITCH))
    for slug, spoken in PHRASES.items():
        path = PHRASES_DIR / f"{slug}.mp3"
        if path.exists():
            continue
        jobs.append((spoken, path, RATE, PITCH))
    for slug, (spoken, rate, pitch) in SFX.items():
        path = SFX_DIR / f"{slug}.mp3"
        if path.exists():
            continue
        jobs.append((spoken, path, rate, pitch))

    for text, path, rate, pitch in jobs:
        await save_audio(text, path, rate=rate, pitch=pitch)
        await asyncio.sleep(0.35)
    print(f"done: {len(jobs)} clips")


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        sys.exit(1)
