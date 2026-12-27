import importlib.util
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("news_quality", ROOT / "scripts" / "news_quality.py")
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class RelatedCoverageTests(unittest.TestCase):
    def test_exact_duplicate_headlines_are_flagged_without_dropping_items(self):
        items = [
            {"id": "ann-1", "kind": "news", "title": "Horror Manga Creator Hideshi Hino Dies at 80"},
            {"id": "mal-1", "kind": "news", "title": "Horror Manga Creator Hideshi Hino Dies at 80"},
        ]
        result = MODULE.annotate_related_coverage(items)
        self.assertEqual(len(result), 2)
        self.assertEqual([x["relatedCoverageCount"] for x in result], [2, 2])
        self.assertEqual(result[0]["relatedCoverageGroup"], result[1]["relatedCoverageGroup"])

    def test_similar_announcement_headlines_are_grouped(self):
        titles = [
            "'Black Clover' Final Season in Production",
            "Black Clover Anime Gets 'Final Season'",
            "Black Clover Final Season Anime Production Announced",
            "Black Clover Final Season Announced With Teaser Visual, Lucius Zogratis Voice Actor and Design",
        ]
        result = MODULE.annotate_related_coverage([
            {"id": str(i), "kind": "news", "title": title} for i, title in enumerate(titles)
        ])
        self.assertTrue(all(x["relatedCoverageCount"] == 4 for x in result))

    def test_overlapping_kaguya_announcements_are_grouped(self):
        result = MODULE.annotate_related_coverage([
            {"id": "a", "kind": "news", "title": "Cosmic Princess Kaguya Anime Film Announces Spinoff Anime Adaptation"},
            {"id": "b", "kind": "news", "title": "Cosmic Princess Kaguya Film Spinoff Manga Gets Anime"},
        ])
        self.assertEqual([x["relatedCoverageCount"] for x in result], [2, 2])

    def test_distinct_topics_and_non_news_items_are_not_grouped(self):
        items = [
            {"id": "a", "kind": "news", "title": "Horror Manga Creator Hideshi Hino Dies at 80"},
            {"id": "b", "kind": "news", "title": "A Tale of the Secret Saint Anime Gets Second Season"},
            {"id": "c", "kind": "blog", "title": "Horror Manga Creator Hideshi Hino Dies at 80"},
        ]
        result = MODULE.annotate_related_coverage(items)
        self.assertTrue(all("relatedCoverageCount" not in x for x in result))

    def test_static_build_pipeline_applies_annotations_before_export(self):
        build = (ROOT / "scripts" / "build_data.py").read_text(encoding="utf-8")
        self.assertIn("from news_quality import annotate_related_coverage", build)
        self.assertIn("items = annotate_related_coverage(items)", build)
        self.assertLess(build.index("items = annotate_related_coverage(items)"),
                        build.index('core = {"items": items'))

    def test_news_cards_show_a_non_destructive_related_coverage_label(self):
        page = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
        self.assertIn("n.relatedCoverageCount>1", page)
        self.assertIn("Related coverage", page)

    def test_result_is_deterministic_and_does_not_mutate_inputs(self):
        items = [
            {"id": "b", "kind": "news", "title": "Horror Manga Creator Hideshi Hino Dies at 80"},
            {"id": "a", "kind": "news", "title": "Horror Manga Creator Hideshi Hino Dies at 80"},
        ]
        before = [dict(x) for x in items]
        one = MODULE.annotate_related_coverage(items)
        two = MODULE.annotate_related_coverage(items)
        self.assertEqual(one, two)
        self.assertEqual(items, before)


if __name__ == "__main__":
    unittest.main()
