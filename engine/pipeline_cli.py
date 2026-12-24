"""KhmerDrama AI Studio — Core Python Processing Engine (stdlib-compatible)."""
from __future__ import annotations

import math
import re
import shutil
import struct
import wave
from dataclasses import dataclass
from pathlib import Path
from typing import List, Tuple


@dataclass
class SubtitleSegment:
    id: int
    start_ms: int
    end_ms: int
    source_text: str
    translated_text: str = ""


def parse_srt_timecode_ms(raw: str) -> int:
    cleaned = raw.strip().replace(",", ".")
    parts = cleaned.split(":")
    if len(parts) != 3:
        return 0
    h, m, s = int(parts[0]), int(parts[1]), float(parts[2])
    return max(0, round((h * 3600 + m * 60 + s) * 1000))


def parse_srt(raw: str) -> List[SubtitleSegment]:
    blocks = [b.strip() for b in re.split(r"\n{2,}", raw.replace("\r\n", "\n").strip()) if b.strip()]
    out: List[SubtitleSegment] = []
    for idx, block in enumerate(blocks, start=1):
        lines = block.splitlines()
        timing_idx = next((i for i, line in enumerate(lines) if "-->" in line), -1)
        if timing_idx < 0:
            continue
        start_str, end_str = [p.strip().split()[0] for p in lines[timing_idx].split("-->", 1)]
        seg_id = int(lines[timing_idx - 1]) if timing_idx > 0 and lines[timing_idx - 1].isdigit() else idx
        text = "\n".join(lines[timing_idx + 1 :]).strip()
        out.append(
            SubtitleSegment(
                id=seg_id,
                start_ms=parse_srt_timecode_ms(start_str),
                end_ms=parse_srt_timecode_ms(end_str),
                source_text=text,
            )
        )
    return out


def validate_khmer_translation(source_text: str, translated_text: str) -> Tuple[bool, List[str]]:
    warnings: List[str] = []
    trimmed = (translated_text or "").strip()
    if not trimmed:
        return False, ["Empty translation"]
    if not re.search(r"[\u1780-\u17FF]", trimmed):
        warnings.append("Missing Khmer Unicode characters")
    if re.search(r"[\u4E00-\u9FFF]", trimmed):
        warnings.append("Untranslated Chinese characters remain")
    if re.search(r"[\u0E00-\u0E7F]", trimmed):
        warnings.append("Unexpected Thai script detected")
    if "三千万" in source_text and "បីសិបលាន" in trimmed:
        warnings.append("Incorrect 30M conversion: expected សាមសិបលាន")
    return len(warnings) == 0, warnings


def build_ffmpeg_reframe_args(input_path: str, output_path: str, aspect_ratio: str = "9:16") -> List[str]:
    filters = {
        "9:16": "scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2,setsar=1",
        "16:9": "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1",
        "1:1": "scale=1080:1080:force_original_aspect_ratio=decrease,pad=1080:1080:(ow-iw)/2:(oh-ih)/2,setsar=1",
        "4:5": "scale=1080:1350:force_original_aspect_ratio=decrease,pad=1080:1350:(ow-iw)/2:(oh-ih)/2,setsar=1",
    }
    vf = filters.get(aspect_ratio, filters["16:9"])
    return [
        "ffmpeg",
        "-y",
        "-i",
        input_path,
        "-vf",
        vf,
        "-c:v",
        "libx264",
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "192k",
        "-movflags",
        "+faststart",
        output_path,
    ]


def synthesize_wav_file(out_path: Path, duration_sec: float = 1.5, freq_hz: float = 160.0) -> Path:
    sample_rate = 48000
    num_samples = max(1, int(sample_rate * duration_sec))
    out_path.parent.mkdir(parents=True, exist_ok=True)
    part_path = out_path.with_suffix(out_path.suffix + ".part")
    with wave.open(str(part_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        frames = bytearray()
        for i in range(num_samples):
            t = i / sample_rate
            env = min(1.0, t / 0.05) * min(1.0, (duration_sec - t) / 0.08)
            val = int(max(-32767, min(32767, 0.15 * env * math.sin(2 * math.pi * freq_hz * t) * 32767)))
            frames.extend(struct.pack("<h", val))
        wf.writeframes(bytes(frames))
    part_path.replace(out_path)
    return out_path


if __name__ == "__main__":
    print(f"Python Engine Ready | ffmpeg={bool(shutil.which('ffmpeg'))}")
