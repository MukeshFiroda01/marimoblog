import pathlib, re, subprocess, unittest
ROOT = pathlib.Path(__file__).resolve().parents[1] / "site"
class MediaHubTests(unittest.TestCase):
    def test_media_hub_uses_official_provider_hosts_only(self):
        page=(ROOT/"media"/"index.html").read_text()
        for host in ("youtube-nocookie.com/embed/","open.spotify.com/embed","w.soundcloud.com/player/","player.twitch.tv/"):
            self.assertIn(host,page)
        self.assertIn("function safeEmbed",page)
        self.assertIn("frame.src=src",page)
    def test_media_hub_rejects_arbitrary_iframe_urls(self):
        page=(ROOT/"media"/"index.html").read_text()
        self.assertIn("if(!src)",page)
        self.assertIn("That URL is not supported",page)
        self.assertIn("referrerPolicy='strict-origin-when-cross-origin'",page)

    def test_saved_media_can_have_a_useful_reader_label(self):
        page=(ROOT/"media"/"index.html").read_text()
        self.assertIn('id="media-title"',page)
        self.assertIn('maxlength="120"',page)
        self.assertIn("title.slice(0,240)",page)
        self.assertIn("u.hostname.replace(/^www\\./,'')+u.pathname",page)
        self.assertNotIn("title:document.title",page)
    def test_local_library_has_no_auth_or_api_dependency(self):
        page=(ROOT/"library"/"index.html").read_text()
        self.assertIn("localStorage",page)
        self.assertIn("marimoblog-library.json",page)
        self.assertIn("Import library",page)
        self.assertNotIn("fetch(",page)
        self.assertNotRegex(page,re.compile(r"/api/(?:login|auth|account)",re.I))
        self.assertIn("x.url.length<=2048",page)
        self.assertIn("/^https:\\/\\//i.test(x.url)",page)
        self.assertIn("f.size>1024*1024",page)
        self.assertIn(".slice(0,500)",page)
        self.assertIn("noopener noreferrer",page)
    def test_public_article_view_loads_the_safe_editorial_image_renderer(self):
        page=(ROOT/"index.html").read_text()
        renderer=(ROOT/"article-images.js").read_text()
        self.assertIn('src="article-images.js"',page)
        self.assertIn("NX_articleImages(a.body)",page)
        self.assertIn("url.protocol !== \"https:\"",renderer)
        self.assertIn('match[2].startsWith("assets/")',renderer)
        self.assertIn('url.pathname.includes("/assets/")',renderer)
        self.assertIn('class="article-cover"',renderer)
        self.assertIn('class="article-gallery"',renderer)
        self.assertIn('loading="lazy"',renderer)
        self.assertIn('referrerpolicy="no-referrer"',renderer)
    def test_browser_article_renderer_reserves_valid_image_dimensions(self):
        script = r"""
const fs = require('node:fs');
const vm = require('node:vm');
const context = {
  window: {},
  document: { baseURI: 'https://example.test/marimoblog/index.html' },
  location: { origin: 'https://example.test' },
  URL: URL
};
vm.runInNewContext(fs.readFileSync('site/article-images.js', 'utf8'), context);
const body = [
  '![cover: Original cover](assets/editorial/cover.svg "Original artwork"){width=1200 height=630}',
  '',
  '![Diagram](https://images.example.test/diagram.webp "Original diagram"){width=1200 height=700}',
  '',
  '![gallery: First tile](https://images.example.test/first.webp){width=800 height=600}',
  '',
  '![gallery: Second tile](https://images.example.test/second.webp){width=800 height=600}',
  '',
  '![Invalid dimensions](https://images.example.test/bad.webp){width=0 height=700}'
].join('\n\n');
const result = context.window.NX_articleImages(body);
if (!result.cover.includes('width="1200" height="630"')) throw new Error('cover dimensions missing');
if (!result.body.includes('width="1200" height="700"')) throw new Error('figure dimensions missing');
if (!result.body.includes('class="article-gallery"') || !result.body.includes('width="800" height="600"')) throw new Error('gallery dimensions missing');
if (result.body.includes('src="https://images.example.test/bad.webp"')) throw new Error('invalid dimensions rendered');
if (!result.body.includes('width=0 height=700')) throw new Error('invalid source block should remain escaped text');
"""
        result = subprocess.run(["node", "-e", script], cwd=ROOT.parent, capture_output=True, text=True)
        if result.returncode:
            raise AssertionError(result.stderr or result.stdout)

    def test_quizzes_are_account_free_and_include_two_interactive_quizzes(self):
        page=(ROOT/"quizzes"/"index.html").read_text()
        self.assertIn("Story Sense",page)
        self.assertIn("Behind the Screen",page)
        self.assertIn("addEventListener(\"click\"",page)
        self.assertIn("api+\"/api/poll\"",page)
        self.assertNotIn("/api/login",page)
        self.assertNotIn("iframe",page.lower())
        self.assertIn('href="quizzes/"', (ROOT/"index.html").read_text())
    def test_guides_and_reviews_have_dedicated_discovery_routes(self):
        page=(ROOT/"index.html").read_text()
        self.assertIn('href="#/guides"',page)
        self.assertIn('href="#/reviews"',page)
        self.assertIn("guides:()=>pgArticles('Guide')",page)
        self.assertIn("reviews:()=>pgArticles('Review')",page)
    def test_navigation_links_are_present(self):
        page=(ROOT/"index.html").read_text()
        self.assertIn('href="media/"',page)
        self.assertIn('href="library/"',page)
if __name__=="__main__": unittest.main()
