"""Offline regression tests for the optional Python audio-generation tooling."""
import hashlib
import importlib.util
import json

from pathlib import Path
import shutil
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('generate_audio', ROOT / 'scripts/generate-audio.py')
assert spec is not None and spec.loader is not None
generator = importlib.util.module_from_spec(spec)
spec.loader.exec_module(generator)


class AudioGenerationTests(unittest.TestCase):
    def setUp(self):
        self.original_output = generator.OUTPUT
        self.temporary = tempfile.TemporaryDirectory(dir=generator.SCRATCH)
        self.output = Path(self.temporary.name)
        setattr(generator, 'OUTPUT', self.output)
        self.music = self.output / 'music/forest_loop.ogg'
        self.music.parent.mkdir()
        shutil.copyfile(ROOT / 'public/audio/music/forest_loop.ogg', self.music)
        self.approved = json.loads((ROOT / 'public/audio/manifest.json').read_text(encoding='utf-8'))['music']
        self.assertEqual(hashlib.sha256(self.music.read_bytes()).hexdigest(), self.approved['sha256'])

    def tearDown(self):
        setattr(generator, 'OUTPUT', self.original_output)
        self.temporary.cleanup()

    def require_preservation(self):
        self.assertTrue(callable(getattr(generator, 'prepare_music', None)), 'The generator needs an explicit music-preserving operation')

    def test_keeps_approved_music_bytes_and_metadata(self):
        self.require_preservation()
        before = self.music.read_bytes()
        actual = generator.prepare_music({'music': self.approved}, keep_music=True)
        self.assertEqual(actual, self.approved)
        self.assertEqual(self.music.read_bytes(), before)

    def test_modified_music_is_rejected_without_reencoding(self):
        self.require_preservation()
        self.music.write_bytes(b'changed music must not be silently accepted')
        with self.assertRaisesRegex(RuntimeError, 'approved music'):
            generator.prepare_music({'music': self.approved}, keep_music=True)
        self.assertEqual(self.music.read_bytes(), b'changed music must not be silently accepted')

    def test_missing_approval_is_rejected(self):
        self.require_preservation()
        with self.assertRaisesRegex(RuntimeError, 'approved music'):
            generator.prepare_music({}, keep_music=True)

    def test_voice_encoding_matches_measured_loudness_target(self):
        source = ROOT / 'tests/fixtures/ava_raw_t3.mp3'
        encoded = self.output / 'normalized_voice.mp3'
        generator.encode(source, encoded)
        result = generator.command(['ffmpeg', '-nostats', '-i', str(encoded), '-af', 'loudnorm=I=-17:TP=-2:LRA=9:print_format=json', '-f', 'null', '-'])
        metrics = json.loads(result.stderr[result.stderr.rfind('{'):result.stderr.rfind('}') + 1])
        self.assertAlmostEqual(float(metrics['input_i']), -17, delta=0.5)
        self.assertLessEqual(float(metrics['input_tp']), -1)


if __name__ == '__main__':
    unittest.main()
