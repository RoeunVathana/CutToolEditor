"""
Real Local Chinese Speech Recognition (ASR) worker powered by faster-whisper.
Outputs strict JSON to stdout so the Node.js backend can consume timestamped segments.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import wave


def load_pcm16_wav_as_float32(wav_path: str):
    import numpy as np

    with wave.open(wav_path, "rb") as wf:
        channels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        frames = wf.readframes(wf.getnframes())
    if sampwidth != 2:
        raise ValueError(f"Expected 16-bit PCM WAV, got {sampwidth * 8}-bit")
    pcm = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    if channels > 1:
        pcm = pcm.reshape(-1, channels).mean(axis=1)
    return pcm


def main() -> int:
    parser = argparse.ArgumentParser(description="Transcribe audio using faster-whisper.")
    parser.add_argument("--audio", required=True, help="Path to 16 kHz mono WAV audio file")
    parser.add_argument("--language", default="zh", help="Language code (default: zh)")
    parser.add_argument("--model", default="tiny", help="Whisper model size (tiny, base, small)")
    args = parser.parse_args()

    if not os.path.exists(args.audio):
        print(json.dumps({"error": f"Audio file not found: {args.audio}"}), flush=True)
        return 2

    try:
        from faster_whisper import WhisperModel
    except ImportError as exc:
        print(
            json.dumps({"error": f"faster-whisper is not installed: {exc}"}),
            flush=True,
        )
        return 3

    audio_array = load_pcm16_wav_as_float32(args.audio)
    model = WhisperModel(args.model, device="cpu", compute_type="int8")
    lang = None if args.language == "auto" else args.language
    segments_iter, info = model.transcribe(
        audio_array,
        language=lang,
        vad_filter=True,
        beam_size=1,
    )

    segments = []
    for idx, seg in enumerate(segments_iter, start=1):
        text = (seg.text or "").strip()
        if not text:
            continue
        segments.append(
            {
                "id": idx,
                "start_ms": max(0, int(round(seg.start * 1000))),
                "end_ms": max(100, int(round(seg.end * 1000))),
                "source_text": text,
            }
        )

    payload = {
        "provider": "faster-whisper",
        "model": args.model,
        "language": getattr(info, "language", args.language),
        "language_probability": round(float(getattr(info, "language_probability", 0.0)), 3),
        "duration_sec": round(float(getattr(info, "duration", 0.0)), 2),
        "segments": segments,
    }
    print(json.dumps(payload, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
