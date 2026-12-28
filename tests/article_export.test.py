#!/usr/bin/env python3
"""Regression tests for stale static article snapshot cleanup."""
import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
from article_export import prune_stale_article_files


class PruneStaleArticleFilesTests(unittest.TestCase):
    def test_empty_successful_export_removes_all_old_article_json(self):
        with tempfile.TemporaryDirectory() as root:
            article_dir = os.path.join(root, "a")
            os.makedirs(article_dir)
            for name in ("1.json", "2.json", "old.json"):
                with open(os.path.join(article_dir, name), "w", encoding="utf-8") as f:
                    f.write("{}")
            with open(os.path.join(article_dir, "README.txt"), "w", encoding="utf-8") as f:
                f.write("keep")

            removed = prune_stale_article_files(article_dir, {})

            self.assertEqual(removed, ["1.json", "2.json", "old.json"])
            self.assertEqual(os.listdir(article_dir), ["README.txt"])

    def test_nonempty_export_keeps_only_current_article_snapshots(self):
        with tempfile.TemporaryDirectory() as article_dir:
            for name in ("1.json", "2.json", "3.json"):
                with open(os.path.join(article_dir, name), "w", encoding="utf-8"):
                    pass

            removed = prune_stale_article_files(
                article_dir, {"a/2.json": {"article": {}}}
            )

            self.assertEqual(removed, ["1.json", "3.json"])
            self.assertEqual(os.listdir(article_dir), ["2.json"])

    def test_missing_directory_is_created_and_empty_export_is_safe(self):
        with tempfile.TemporaryDirectory() as root:
            article_dir = os.path.join(root, "missing", "a")
            self.assertEqual(prune_stale_article_files(article_dir, {}), [])
            self.assertTrue(os.path.isdir(article_dir))


if __name__ == "__main__":
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(PruneStaleArticleFilesTests)
    result = unittest.TextTestRunner(stream=sys.stdout, verbosity=2).run(suite)
    sys.exit(not result.wasSuccessful())
