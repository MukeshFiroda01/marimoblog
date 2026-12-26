import json
import pathlib
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from render_publication import render_publication


class PublicationRendererTests(unittest.TestCase):
    def test_renders_safe_article_html_and_includes_it_in_sitemap(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = pathlib.Path(tmp) / "site"
            data = site / "data" / "a"
            data.mkdir(parents=True)
            (data / "17.json").write_text(json.dumps({
                "article": {
                    "id": 17,
                    "kind": "Analysis",
                    "title": "A <careful> & useful title",
                    "body": "First paragraph with <script>alert(1)</script>.\n\nSecond paragraph & context.\n\n![A quiet anime-inspired fantasy city at sunset](https://images.example.test/city.jpg "A visual break after the worldbuilding section")",
                    "created": "2026-12-27 10:30:00"
                },
                "comments": []
            }), encoding="utf-8")

            result = render_publication(site, [{"id": 17}], "https://example.test/marimoblog")
            page = (site / "articles" / "17" / "index.html").read_text(encoding="utf-8")
            self.assertEqual(result["article_pages"], 1)
            self.assertIn("<title>A &lt;careful&gt; &amp; useful title — MarimoBlog</title>", page)
            self.assertIn('rel="canonical" href="https://example.test/marimoblog/articles/17/"', page)
            self.assertIn('type="application/ld+json"', page)
            self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", page)
            self.assertNotIn("<script>alert(1)</script>", page)
            self.assertIn("First paragraph", page)
            self.assertIn("Second paragraph &amp; context.", page)
            self.assertIn('<figure class="article-figure"><img src="https://images.example.test/city.jpg"', page)
            self.assertIn('loading="lazy" decoding="async"', page)
            self.assertIn("A visual break after the worldbuilding section", page)

            sitemap = (site / "sitemap.xml").read_text(encoding="utf-8")
            self.assertIn("https://example.test/marimoblog/articles/17/", sitemap)
            self.assertIn("https://example.test/marimoblog/privacy.html", sitemap)\n            self.assertIn("https://example.test/marimoblog/media/", sitemap)\n            self.assertIn("https://example.test/marimoblog/library/", sitemap)

    def test_removes_stale_generated_article_pages(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = pathlib.Path(tmp) / "site"
            data = site / "data" / "a"
            data.mkdir(parents=True)
            (site / "articles" / "99").mkdir(parents=True)
            (site / "articles" / "99" / "index.html").write_text("stale", encoding="utf-8")
            result = render_publication(site, [], "https://example.test")
            self.assertEqual(result["article_pages"], 0)
            self.assertFalse((site / "articles" / "99").exists())
            self.assertNotIn("/articles/99/", (site / "sitemap.xml").read_text(encoding="utf-8"))

    def test_requires_https_base_url(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(ValueError):
                render_publication(pathlib.Path(tmp), [], "http://example.test")


if __name__ == "__main__":
    unittest.main()
