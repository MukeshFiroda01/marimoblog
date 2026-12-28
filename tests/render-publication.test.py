import json
import pathlib
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from render_publication import render_publication, _inline_markdown


class PublicationRendererTests(unittest.TestCase):
    def test_inline_markdown_rejects_malformed_https_ports(self):
        rendered = _inline_markdown(
            "[bad port](https://images.example.test:invalid/path) "
            "[malformed host](https://[broken/path) "
            "[valid link](https://example.test/path)"
        )
        self.assertNotIn('<a href="https://images.example.test:invalid/path"', rendered)
        self.assertIn("[bad port](https://images.example.test:invalid/path)", rendered)
        self.assertIn("[malformed host](https://[broken/path)", rendered)
        self.assertIn('<a href="https://example.test/path"', rendered)
        self.assertIn('rel="noopener noreferrer"', rendered)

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
                    "body": "First paragraph with <script>alert(1)</script>.\n\nSecond paragraph & context.\n\n![A quiet anime-inspired fantasy city at sunset](https://images.example.test/city.jpg)",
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
            self.assertIn("Save to My Library", page)
            self.assertIn("../../save-article.js", page)
            self.assertIn("Second paragraph &amp; context.", page)
            self.assertIn('<figure class="article-figure"><img src="https://images.example.test/city.jpg"', page)
            self.assertIn('loading="lazy" decoding="async"', page)

            sitemap = (site / "sitemap.xml").read_text(encoding="utf-8")
            self.assertIn("https://example.test/marimoblog/articles/17/", sitemap)
            self.assertIn("https://example.test/marimoblog/privacy.html", sitemap)
            self.assertIn("https://example.test/marimoblog/media/", sitemap)
            self.assertIn("https://example.test/marimoblog/library/", sitemap)
            self.assertIn("https://example.test/marimoblog/quizzes/", sitemap)

    def test_renders_cover_section_images_and_grouped_gallery_safely(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = pathlib.Path(tmp) / "site"
            data = site / "data" / "a"
            data.mkdir(parents=True)
            body = (
                "Opening introduction.\n\n"
                "![cover: A quiet city at sunset](assets/editorial/cover.svg \"Cover art · Credit: MarimoBlog original · License: original\")\n\n"
                "A paragraph that introduces the next visual.\n\n"
                "![gallery: Character concept one](https://images.example.test/one.webp \"Credit: original\")\n\n"
                "![gallery: Character concept two](https://images.example.test/two.webp \"Credit: original\")\n\n"
                "![Unsafe image](http://images.example.test/nope.jpg)"
            )
            (data / "18.json").write_text(json.dumps({
                "article": {"id": 18, "kind": "Guide", "title": "Visual storytelling", "body": body,
                            "created": "2026-12-27 10:30:00"},
                "comments": []
            }), encoding="utf-8")
            render_publication(site, [{"id": 18}], "https://example.test/marimoblog")
            page = (site / "articles" / "18" / "index.html").read_text(encoding="utf-8")
            self.assertIn('class="article-cover"', page)
            self.assertIn('src="https://example.test/marimoblog/assets/editorial/cover.svg"', page)
            self.assertIn('name="description" content="Opening introduction.', page)
            self.assertNotIn('name="description" content="Opening introduction. ![cover:', page)
            self.assertIn('fetchpriority="high"', page)
            self.assertIn('class="article-gallery"', page)
            self.assertEqual(page.count('<figure class="article-figure">'), 2)
            self.assertIn('alt="Character concept one"', page)
            self.assertIn('Credit: original', page)
            self.assertIn('loading="lazy" decoding="async"', page)
            self.assertIn('http://images.example.test/nope.jpg', page)
            self.assertNotIn('<img src="http://images.example.test/nope.jpg"', page)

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
        invalid = (
            "http://example.test",
            "https://user:password@example.test",
            "https://example.test/path?preview=1",
            "https://example.test/path#fragment",
            "https://example.test:invalid/path",
            r"https://example.test\path",
        )
        for base_url in invalid:
            with self.subTest(base_url=base_url), tempfile.TemporaryDirectory() as tmp:
                with self.assertRaises(ValueError):
                    render_publication(pathlib.Path(tmp), [], base_url)

    def test_accepts_https_github_pages_subpath(self):
        with tempfile.TemporaryDirectory() as tmp:
            result = render_publication(pathlib.Path(tmp), [], "https://example.test/marimoblog/")
            self.assertEqual(result["article_pages"], 0)
            self.assertIn("https://example.test/marimoblog/privacy.html",
                          (pathlib.Path(tmp) / "sitemap.xml").read_text(encoding="utf-8"))


    def test_intrinsic_image_dimensions_reserve_layout_space(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = pathlib.Path(tmp) / "site"
            data = site / "data" / "a"
            data.mkdir(parents=True)
            body = (
                "Opening paragraph.\n\n"
                "![cover: Original cover](assets/editorial/cover.svg \"Original artwork\"){width=1200 height=630}\n\n"
                "![Diagram](https://images.example.test/diagram.webp \"Original diagram\"){width=1200 height=700}\n\n"
                "![gallery: First tile](https://images.example.test/first.webp){width=800 height=600}\n\n"
                "![gallery: Second tile](https://images.example.test/second.webp){width=800 height=600}\n\n"
                "![Invalid dimensions](https://images.example.test/bad.webp){width=0 height=700}"
            )
            (data / "19.json").write_text(json.dumps({
                "article": {"id": 19, "kind": "Analysis", "title": "Image dimensions",
                            "body": body, "created": "2026-12-27 10:30:00"},
                "comments": []
            }), encoding="utf-8")
            render_publication(site, [{"id": 19}], "https://example.test/marimoblog")
            page = (site / "articles" / "19" / "index.html").read_text(encoding="utf-8")
            self.assertIn('alt="Original cover" width="1200" height="630"', page)
            self.assertIn('alt="Diagram" width="1200" height="700"', page)
            self.assertIn('class="article-gallery"', page)
            self.assertIn('width="800" height="600"', page)
            self.assertNotIn('src="https://images.example.test/bad.webp"', page)
            self.assertIn('width=0 height=700', page)



    def test_renders_safe_markdown_blocks_and_inline_formatting(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = pathlib.Path(tmp) / "site"
            data = site / "data" / "a"
            data.mkdir(parents=True)
            body = (
                "## A useful section\n\n"
                "A **bold point**, an *emphasis*, and \x60safe_code\x60.\n\n"
                "- First item\n- Second item with **detail**\n\n"
                "1. Step one\n2. Step two\n\n"
                "> A quoted observation.\n\n"
                "Read [the source](https://example.test/reference).\n\n"
                "<script>alert(1)</script> [bad](javascript:alert(1))"
            )
            (data / "20.json").write_text(json.dumps({
                "article": {"id": 20, "kind": "Guide", "title": "Markdown rendering",
                            "body": body, "created": "2026-12-27 10:30:00"},
                "comments": []
            }), encoding="utf-8")
            render_publication(site, [{"id": 20}], "https://example.test/marimoblog")
            page = (site / "articles" / "20" / "index.html").read_text(encoding="utf-8")
            self.assertIn("<h2>A useful section</h2>", page)
            self.assertIn("<strong>bold point</strong>", page)
            self.assertIn("<em>emphasis</em>", page)
            self.assertIn("<code>safe_code</code>", page)
            self.assertIn("<ul><li>First item</li><li>Second item with <strong>detail</strong></li></ul>", page)
            self.assertIn("<ol><li>Step one</li><li>Step two</li></ol>", page)
            self.assertIn("<blockquote><p>A quoted observation.</p></blockquote>", page)
            self.assertIn('href="https://example.test/reference"', page)
            self.assertIn("&lt;script&gt;alert(1)&lt;/script&gt;", page)
            self.assertNotIn("<script>alert(1)</script>", page)
            self.assertIn("[bad](javascript:alert(1))", page)
            self.assertNotIn('href="javascript:', page)


    def test_rejects_malformed_image_hosts_and_ports_without_failing_build(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = pathlib.Path(tmp) / "site"
            data = site / "data" / "a"
            data.mkdir(parents=True)
            body = (
                "![Malformed host](https://[broken/path.jpg)\n\n"
                "![Invalid port](https://images.example.test:invalid/bad.jpg)"
            )
            (data / "22.json").write_text(json.dumps({
                "article": {"id": 22, "kind": "Guide", "title": "Malformed image URLs",
                            "body": body, "created": "2026-12-27 10:30:00"},
                "comments": []
            }), encoding="utf-8")
            render_publication(site, [{"id": 22}], "https://example.test/marimoblog")
            page = (site / "articles" / "22" / "index.html").read_text(encoding="utf-8")
            self.assertNotIn('<img src="https://[broken/path.jpg"', page)
            self.assertNotIn('<img src="https://images.example.test:invalid/bad.jpg"', page)
            self.assertIn("Malformed host", page)
            self.assertIn("Invalid port", page)

    def test_escapes_image_alt_text_and_captions(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = pathlib.Path(tmp) / "site"
            data = site / "data" / "a"
            data.mkdir(parents=True)
            body = (
                '![<img src=x onerror=alert(1)>](https://images.example.test/a.webp '
                '"caption <svg onload=alert(1)>")'
            )
            (data / "21.json").write_text(json.dumps({
                "article": {"id": 21, "kind": "Guide", "title": "Escaped image metadata",
                            "body": body, "created": "2026-12-27 10:30:00"},
                "comments": []
            }), encoding="utf-8")
            render_publication(site, [{"id": 21}], "https://example.test/marimoblog")
            page = (site / "articles" / "21" / "index.html").read_text(encoding="utf-8")
            self.assertIn('alt="&lt;img src=x onerror=alert(1)&gt;"', page)
            self.assertIn('<figcaption>caption &lt;svg onload=alert(1)&gt;</figcaption>', page)
            self.assertNotIn('<img src=x onerror=', page)
            self.assertNotIn('<svg onload=', page)


if __name__ == "__main__":
    unittest.main()
