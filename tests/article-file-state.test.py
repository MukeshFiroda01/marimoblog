import json
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
import sys
sys.path.insert(0, str(ROOT / "scripts"))
from article_file_state import snapshot_article_files, prune_stale_article_files, should_preserve_publication, export_response_is_authoritative


class ArticleFileStateTests(unittest.TestCase):
    def test_snapshot_matches_full_export_json_structure(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp) / "a"
            directory.mkdir()
            payload = {"article": {"id": 7, "body": "hello"}, "comments": []}
            (directory / "7.json").write_text(json.dumps(payload), encoding="utf-8")
            snapshot, missing = snapshot_article_files(tmp, [7])
            self.assertEqual(snapshot, {"a/7.json": payload})
            self.assertEqual(missing, [])

    def test_missing_or_corrupt_file_is_reported_for_full_refetch(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp) / "a"
            directory.mkdir()
            (directory / "8.json").write_text("{broken", encoding="utf-8")
            snapshot, missing = snapshot_article_files(tmp, [7, 8])
            self.assertEqual(snapshot, {})
            self.assertEqual(set(missing), {"7.json", "8.json"})

    def test_pruning_keeps_current_ids_and_removes_orphans(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp) / "a"
            directory.mkdir()
            for name in ("1.json", "2.json", "notes.txt"):
                (directory / name).write_text("{}", encoding="utf-8")
            removed = prune_stale_article_files(tmp, [2])
            self.assertEqual(removed, ["1.json"])
            self.assertTrue((directory / "2.json").exists())
            self.assertTrue((directory / "notes.txt").exists())

    def test_empty_fresh_export_prunes_all_stale_article_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp) / "a"
            directory.mkdir()
            for name in ("1.json", "2.json"):
                (directory / name).write_text("{}", encoding="utf-8")
            removed = prune_stale_article_files(tmp, [])
            self.assertEqual(set(removed), {"1.json", "2.json"})
            self.assertEqual(list(directory.glob("*.json")), [])

    def test_preserves_last_publication_when_export_fails_and_cache_is_incomplete(self):
        self.assertTrue(should_preserve_publication(None, ["7.json"]))
        self.assertTrue(should_preserve_publication({"error": "upstream"}, ["7.json"]))
        self.assertFalse(should_preserve_publication(None, []))
        self.assertTrue(should_preserve_publication({"unchanged": True}, ["7.json"]))
        self.assertFalse(should_preserve_publication({"articles": []}, ["7.json"]))
        self.assertTrue(export_response_is_authoritative({"unchanged": True}))
        self.assertTrue(export_response_is_authoritative({"articles": []}))
        self.assertFalse(export_response_is_authoritative({"error": "bad response"}))
        self.assertFalse(export_response_is_authoritative({"unchanged": False}))

    def test_full_then_unchanged_snapshot_has_identical_fingerprint_input(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp) / "a"
            directory.mkdir()
            payload = {"article": {"id": 9, "body": "same"}, "comments": []}
            (directory / "9.json").write_text(json.dumps(payload), encoding="utf-8")
            full_export_snapshot = {"a/9.json": payload}
            unchanged_snapshot, missing = snapshot_article_files(tmp, [9])
            self.assertEqual(missing, [])
            self.assertEqual(unchanged_snapshot, full_export_snapshot)


if __name__ == "__main__":
    unittest.main()
