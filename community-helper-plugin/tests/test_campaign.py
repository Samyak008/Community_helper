import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))

from campaign import approve, plan, inventory


class CampaignTests(unittest.TestCase):

    def setUp(self):
        self.c = json.loads(
            (ROOT / "examples/campaign.json").read_text(encoding="utf-8")
        )

    def test_graphic_fallback(self):
        result = plan(approve(self.c))
        self.assertEqual(result["status"], "plan_only")
        self.assertEqual(
            result["scenes"][0]["kind"], "original_graphic"
        )

    def test_missing_approval(self):
        with self.assertRaises(ValueError):
            plan(self.c)

    def test_stale_approval(self):
        approve(self.c)
        self.c["event"]["title"] = "Changed"
        with self.assertRaises(ValueError):
            plan(self.c)

    def test_empty_title(self):
        self.c["event"]["title"] = " "
        with self.assertRaises(ValueError):
            approve(self.c)

    def test_timezone_mismatch(self):
        self.c["event"]["starts_at"] = "2027-01-16T15:00:00+00:00"
        with self.assertRaises(ValueError):
            approve(self.c)

    def test_media_permissions(self):
        self.c["sources"] = [{
            "id": "s",
            "kind": "local",
            "access": "available",
            "reuse": "approved"
        }]

        self.c["assets"] = [{
            "id": "a",
            "kind": "image",
            "path": "a.png",
            "sha256": "a" * 64,
            "source_id": "s",
            "permission": "approved"
        }]

        self.c["poster_asset_id"] = "a"

        self.assertEqual(
            plan(approve(self.c))["scenes"][0]["asset_id"], "a"
        )

        self.c["assets"][0]["permission"] = "unknown"

        with self.assertRaises(ValueError):
            plan(self.c)

    def test_inventory_deduplication(self):
        with tempfile.TemporaryDirectory() as folder:
            for filename in ("a.jpg", "b.jpg"):
                (Path(folder) / filename).write_bytes(b"fixture")

            result = inventory(folder)

            self.assertEqual(len(result["assets"]), 1)
            self.assertEqual(len(result["skipped"]), 1)


if __name__ == "__main__":
    unittest.main()
