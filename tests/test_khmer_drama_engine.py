import tempfile
import unittest
from pathlib import Path

from engine.pipeline_cli import (
    build_ffmpeg_reframe_args,
    parse_srt,
    synthesize_wav_file,
    validate_khmer_translation,
)


class TestKhmerDramaPythonEngine(unittest.TestCase):
    def test_parse_srt_zero_drift(self) -> None:
        raw = "1\n00:00:01,000 --> 00:00:03,500\n老板，这份合同三千万！\n"
        segs = parse_srt(raw)
        self.assertEqual(len(segs), 1)
        self.assertEqual(segs[0].id, 1)
        self.assertEqual(segs[0].start_ms, 1000)
        self.assertEqual(segs[0].end_ms, 3500)

    def test_khmer_validation_gate(self) -> None:
        ok, errs = validate_khmer_translation("三千万", "ថៅកែ កិច្ចសន្យានេះមានតម្លៃសាមសិបលាន!")
        self.assertTrue(ok)
        self.assertEqual(errs, [])

        bad, errs2 = validate_khmer_translation("三千万", "ថៅកែ បីសិបលាន!")
        self.assertFalse(bad)
        self.assertTrue(any("សាមសិបលាន" in e for e in errs2))

    def test_ffmpeg_args_and_wav_synthesis(self) -> None:
        args = build_ffmpeg_reframe_args("in.mp4", "out.mp4", "9:16")
        self.assertIn("setsar=1", " ".join(args))
        with tempfile.TemporaryDirectory() as tmp:
            wav_path = synthesize_wav_file(Path(tmp) / "test.wav", duration_sec=0.5)
            self.assertTrue(wav_path.exists())
            self.assertGreater(wav_path.stat().st_size, 1000)


if __name__ == "__main__":
    unittest.main()
