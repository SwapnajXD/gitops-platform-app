import tempfile
import unittest
from pathlib import Path

from scripts.promote_image import promote


TAG = "sha-" + "a" * 40
DIGEST = "sha256:" + "b" * 64


class PromoteImageTests(unittest.TestCase):
    def test_sets_full_tag_and_digest_without_changing_other_values(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "values.yaml"
            path.write_text("replicaCount: 2\nimage:\n  repository: example/app\n  tag: sha-old\n  digest: \"\"\n  pullPolicy: IfNotPresent\n")

            promote(path, TAG, DIGEST)

            self.assertEqual(
                path.read_text(),
                f"replicaCount: 2\nimage:\n  repository: example/app\n  tag: {TAG}\n  digest: {DIGEST}\n  pullPolicy: IfNotPresent\n",
            )

    def test_rejects_short_tag_without_writing(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "values.yaml"
            original = "image:\n  tag: sha-1234567\n  digest: \"\"\n"
            path.write_text(original)

            with self.assertRaisesRegex(ValueError, "full 40-character"):
                promote(path, "sha-1234567", DIGEST)

            self.assertEqual(path.read_text(), original)

    def test_rejects_invalid_digest(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "values.yaml"
            path.write_text("image:\n  tag: \"\"\n  digest: \"\"\n")

            with self.assertRaisesRegex(ValueError, "sha256 digest"):
                promote(path, TAG, "sha256:invalid")


if __name__ == "__main__":
    unittest.main()
