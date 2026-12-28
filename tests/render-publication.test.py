import json
import pathlib
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from render_publication import render_publication


class PublicationRendererTests(unittest.TestCase):
    def _site(self, root):
        site = pathlib.Path(root) / "site"
        data = site / "data" / "a"
        data.mkdir(parents=True)
        (site / "legal.css").write_text("body{}", encoding="utf-8")
        (site / "about.html").write_text("about", encoding="utf-8")
        (data / "17.json").write_text(json.dumps({
            "article": {
                "id": 17, "kind": "Analysis",
                "title": "A <careful> & useful title",
                "body": "# Heading\n\nFirst **bold** paragraph with <script>alert(1)</script>.\n\n[Official source](https://example.com/story)",
                "created": "2026-12-27T10:30:00Z",
            }, "comments": []
        }), encoding="utf-8")
        return site

    def test_renders_safe_markdown_article_and_includes_it_in_sitemap(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = self._site(tmp)
            result = render_publication(site, [{"id": 17}], "https://example.test/marimoblog")
            page = (site / "articles" / "17" / "index.html").read_text(encoding="utf-8")
            self.assertEqual(result["article_pages"], 1)
            self.assertTrue(result["changed"])
            self.assertIn("<title>A &lt;careful&gt; &amp; useful title — MarimoBlog</title>", page)
            self.assertIn('rel="canonical" href="https://example.test/marimoblog/articles/17/"', page)
            self.assertIn('type="application/ld+json"', page)
            self.assertIn("<h1>Heading</h1>", page)
            self.assertIn("<strong>bold</strong>", page)
            self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", page)
            self.assertNotIn("<script>alert(1)</script>", page)
            self.assertIn('href="https://example.com/story"', page)
            sitemap = (site / "sitemap.xml").read_text(encoding="utf-8")
            self.assertIn("https://example.test/marimoblog/articles/17/", sitemap)
            self.assertIn("https://example.test/marimoblog/privacy.html", sitemap)

            second = render_publication(site, [{"id": 17}], "https://example.test/marimoblog")
            self.assertFalse(second["changed"], "unchanged pages and sitemap should not force a deployment")

            (site / "articles" / "17" / "index.html").unlink()
            repaired = render_publication(site, [{"id": 17}], "https://example.test/marimoblog")
            self.assertTrue(repaired["changed"])
            self.assertTrue((site / "articles" / "17" / "index.html").is_file())

    def test_removes_stale_pages_after_authoritative_empty_export(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = pathlib.Path(tmp) / "site"
            (site / "articles" / "99").mkdir(parents=True)
            (site / "articles" / "99" / "index.html").write_text("stale", encoding="utf-8")
            result = render_publication(site, [], "https://example.test", authoritative=True)
            self.assertEqual(result["article_pages"], 0)
            self.assertFalse((site / "articles" / "99").exists())
            self.assertNotIn("/articles/99/", (site / "sitemap.xml").read_text(encoding="utf-8"))

    def test_preserves_last_good_page_when_export_is_not_authoritative(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = pathlib.Path(tmp) / "site"
            (site / "articles" / "99").mkdir(parents=True)
            (site / "articles" / "99" / "index.html").write_text("last good", encoding="utf-8")
            result = render_publication(site, [], "https://example.test", authoritative=False)
            self.assertTrue((site / "articles" / "99" / "index.html").is_file())
            self.assertIn("/articles/99/", (site / "sitemap.xml").read_text(encoding="utf-8"))

    def test_incomplete_article_cache_does_not_delete_existing_static_page(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = pathlib.Path(tmp) / "site"
            (site / "articles" / "17").mkdir(parents=True)
            (site / "articles" / "17" / "index.html").write_text("last good", encoding="utf-8")
            result = render_publication(site, [{"id": 17}], "https://example.test", authoritative=True)
            self.assertFalse(result["complete"])
            self.assertTrue((site / "articles" / "17" / "index.html").is_file())

    def test_requires_valid_https_base_url(self):
        with tempfile.TemporaryDirectory() as tmp:
            for base in ("http://example.test", "https://user:pass@example.test", "https://example.test?x=1"):
                with self.assertRaises(ValueError):
                    render_publication(pathlib.Path(tmp), [], base)


    def test_includes_offer_page_in_sitemap(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = pathlib.Path(tmp) / "site"
            site.mkdir(parents=True)
            (site / "offers.html").write_text("offers", encoding="utf-8")
            result = render_publication(site, [], "https://example.test/marimoblog")
            sitemap = (site / "sitemap.xml").read_text(encoding="utf-8")
            self.assertIn("https://example.test/marimoblog/offers.html", sitemap)


if __name__ == "__main__":
    unittest.main()
