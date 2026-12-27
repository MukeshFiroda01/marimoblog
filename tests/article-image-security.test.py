import json
import pathlib
import sys
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from render_publication import render_publication


class ArticleImageSecurityTests(unittest.TestCase):
    def test_untrusted_image_urls_are_not_rendered_and_attributes_are_escaped(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = pathlib.Path(tmp) / "site"
            data = site / "data" / "a"
            data.mkdir(parents=True)
            body = (
                "Opening paragraph.\n\n"
                "![Safe alt <tag>](https://images.example.test/safe.webp \"Caption <img src=x onerror=alert(1)>\")\n\n"
                "![Credentials](https://reader:secret@images.example.test/private.webp)\n\n"
                "![Traversal](assets/../private.svg)\n\n"
                "![Encoded traversal](assets/editorial/%2e%2e/%2e%2e/private.svg)\n\n"
                "![Backslash traversal](assets/editorial/..\\private.svg)\n\n"
                "![Non-editorial local asset](assets/private/config.json)\n\n"
                "![Local query](assets/editorial/cover.svg?raw=1)\n\n"
                "![Script URL](javascript:alert(1))\n\n"
                "![Plain HTTP](http://images.example.test/nope.webp)\n\n"
                "![Data URL](data:image/svg+xml,not-an-image)"
            )
            (data / "91.json").write_text(json.dumps({
                "article": {
                    "id": 91, "kind": "Guide", "title": "Image safety", "body": body,
                    "created": "2026-12-27 10:30:00"
                },
                "comments": []
            }), encoding="utf-8")

            render_publication(site, [{"id": 91}], "https://example.test/marimoblog")
            page = (site / "articles" / "91" / "index.html").read_text(encoding="utf-8")

            self.assertEqual(page.count('<figure class="article-figure">'), 1)
            self.assertIn('alt="Safe alt &lt;tag&gt;"', page)
            self.assertIn('Caption &lt;img src=x onerror=alert(1)&gt;', page)
            self.assertNotIn('onerror=alert(1)>', page)
            self.assertNotIn('src="https://reader:secret@', page)
            self.assertNotIn('src="http://images.example.test/nope.webp"', page)
            self.assertNotIn('src="javascript:', page)
            self.assertNotIn('src="data:', page)
            self.assertNotIn('src="https://example.test/marimoblog/assets/../private.svg"', page)
            self.assertNotIn('/assets/editorial/%2e%2e/', page)
            self.assertNotIn('/assets/editorial/..\\\\private.svg', page)
            self.assertNotIn('/assets/private/config.json', page)
            self.assertNotIn('/assets/editorial/cover.svg?raw=1', page)
            self.assertIn('&lt;img src=x onerror=alert(1)&gt;', page)


    def test_browser_renderer_has_matching_local_asset_guards(self):
        renderer = (ROOT / "site" / "article-images.js").read_text(encoding="utf-8")
        self.assertIn(r'^editorial\\/[A-Za-z0-9][A-Za-z0-9._/-]*
    unittest.main()
, renderer)
        self.assertIn('segment === ".."', renderer)
        self.assertIn('segment === "."', renderer)
        self.assertIn('url.protocol !== "https:"', renderer)
        self.assertIn('url.origin !== location.origin', renderer)
        self.assertIn('url.search || url.hash', renderer)
        self.assertIn(r'/[\\\\\\\\?#%]/', renderer)


if __name__ == "__main__":
    unittest.main()
