#!/usr/bin/env python3
"""Regression tests for repairing missing/corrupt static article snapshots."""
import json
import os
import sys
import tempfile
import unittest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "scripts"))
from article_file_state import missing_article_files


class MissingArticleFilesTests(unittest.TestCase):
    def test_valid_article_snapshot_does_not_force_full_export(self):
        with tempfile.TemporaryDirectory() as root:
            directory = os.path.join(root, "a")
            os.makedirs(directory)
            with open(os.path.join(directory, "7.json"), "w", encoding="utf-8") as f:
                json.dump({"article": {"id": 7, "title": "A", "body": "Body"}}, f)
            self.assertEqual(missing_article_files(root, [7]), [])

    def test_missing_corrupt_and_incomplete_snapshots_trigger_repair(self):
        with tempfile.TemporaryDirectory() as root:
            directory = os.path.join(root, "a")
            os.makedirs(directory)
            with open(os.path.join(directory, "2.json"), "w", encoding="utf-8") as f:
                f.write("{broken")
            with open(os.path.join(directory, "3.json"), "w", encoding="utf-8") as f:
                json.dump({"article": {"id": 99, "title": "Wrong ID", "body": "Body"}}, f)
            with open(os.path.join(directory, "4.json"), "w", encoding="utf-8") as f:
                json.dump({"article": {"id": 4, "title": "No body"}}, f)
            self.assertEqual(
                missing_article_files(root, [1, 2, 3, 4]),
                ["1.json", "2.json", "3.json", "4.json"],
            )

    def test_empty_article_list_needs_no_snapshot_repair(self):
        with tempfile.TemporaryDirectory() as root:
            self.assertEqual(missing_article_files(root, []), [])

    def test_invalid_ids_are_reported_without_path_traversal(self):
        with tempfile.TemporaryDirectory() as root:
            self.assertEqual(missing_article_files(root, ["../secret", 0]), ["../secret", "0"])


if __name__ == "__main__":
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(MissingArticleFilesTests)
    result = unittest.TextTestRunner(stream=sys.stdout, verbosity=2).run(suite)
    sys.exit(not result.wasSuccessful())
