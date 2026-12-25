"""
Real Local Chinese Speech Recognition (ASR) worker powered by faster-whisper.
Uses anti-hallucination settings, Simplified Chinese prompt anchoring, and CJK quality
filtering so background music / SFX never produce gibberish English tokens.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import wave


CJK_RE = re.compile(r"[\u4E00-\u9FFF]")
KNOWN_HALLUCINATIONS = (
    "请不吝点赞",
    "订阅 转发",
    "打赏",
    "明镜与点点",
    "字幕由",
    "Thank you for watching",
    "Subscribe",
)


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
    parser.add_argument("--model", default="base", help="Whisper model size (tiny, base, small)")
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
    cpu_threads = min(16, max(4, os.cpu_count() or 4))
    model = WhisperModel(
        args.model,
        device="cpu",
        compute_type="int8",
        cpu_threads=cpu_threads,
    )
    lang = None if args.language == "auto" else args.language
    initial_prompt = "以下是简体中文影视对话。" if lang == "zh" else None

    segments_iter, info = model.transcribe(
        audio_array,
        language=lang,
        initial_prompt=initial_prompt,
        vad_filter=True,
        vad_parameters={"min_silence_duration_ms": 500, "speech_pad_ms": 250},
        beam_size=2,
        condition_on_previous_text=False,
        no_speech_threshold=0.6,
        compression_ratio_threshold=2.2,
        log_prob_threshold=-1.0,
    )

    segments = []
    filtered_hallucinations = 0
    prev_text = ""

    for seg in segments_iter:
        text = (seg.text or "").strip()
        if not text:
            continue
        # Reject known Whisper silence/music hallucinations (e.g., "请不吝点赞 订阅 转发 打赏")
        if any(phrase in text for phrase in KNOWN_HALLUCINATIONS):
            filtered_hallucinations += 1
            continue
        # Reject non-Chinese gibberish hallucinations (e.g. "BWelliPulite", "NipSand") when transcribing Chinese
        if lang == "zh" and not CJK_RE.search(text):
            filtered_hallucinations += 1
            continue
        # Reject repeated hallucination loops
        if text == prev_text and len(text) <= 20:
            filtered_hallucinations += 1
            continue
        # Reject very high no_speech probability segments
        if getattr(seg, "no_speech_prob", 0.0) > 0.8:
            filtered_hallucinations += 1
            continue

        prev_text = text
        avg_logprob = float(getattr(seg, "avg_logprob", -0.35))
        confidence = round(min(0.99, max(0.05, math.exp(max(-4.0, avg_logprob)))), 3)
        no_speech_prob = round(float(getattr(seg, "no_speech_prob", 0.0)), 3)
        segments.append(
            {
                "id": len(segments) + 1,
                "start_ms": max(0, int(round(seg.start * 1000))),
                "end_ms": max(100, int(round(seg.end * 1000))),
                "source_text": text,
                "confidence": confidence,
                "no_speech_prob": no_speech_prob,
            }
        )

    payload = {
        "provider": "faster-whisper",
        "model": args.model,
        "language": getattr(info, "language", args.language),
        "language_probability": round(float(getattr(info, "language_probability", 0.0)), 3),
        "duration_sec": round(float(getattr(info, "duration", 0.0)), 2),
        "filtered_hallucinations": filtered_hallucinations,
        "segments": segments,
    }
    print(json.dumps(payload, ensure_ascii=False), flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
