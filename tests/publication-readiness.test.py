import pathlib
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
PAGES = [
    "about.html",
    "editorial-policy.html",
    "privacy.html",
    "terms.html",
    "disclosures.html",
    "contact.html",
]

index = (SITE / "index.html").read_text(encoding="utf-8")
for page in PAGES:
    path = SITE / page
    if not path.is_file():
        raise SystemExit(f"Missing publication page: {page}")
    content = path.read_text(encoding="utf-8")
    if '<html lang="en">' not in content or '<meta name="viewport"' not in content:
        raise SystemExit(f"Missing language or viewport metadata: {page}")
    if 'name="description"' not in content or '<title>' not in content:
        raise SystemExit(f"Missing SEO title/description: {page}")
    if 'href="legal.css"' not in content:
        raise SystemExit(f"Missing shared legal stylesheet: {page}")
    if page not in index:
        raise SystemExit(f"Homepage footer does not link to {page}")

css = (SITE / "legal.css").read_text(encoding="utf-8")
if "--line:rgba(242,239,233,.12)" not in css:
    raise SystemExit("Legal stylesheet token is missing.")
if css.count("{") != css.count("}"):
    raise SystemExit("Legal stylesheet has unbalanced braces.")

robots = (SITE / "robots.txt").read_text(encoding="utf-8")
if "Disallow: /admin.html" not in robots or "Sitemap:" not in robots:
    raise SystemExit("robots.txt must hide the admin page and declare the sitemap.")

tree = ET.parse(SITE / "sitemap.xml")
ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
urls = [node.text for node in tree.findall(".//s:loc", ns)]
if not urls or len(urls) != len(set(urls)):
    raise SystemExit("Sitemap is empty or contains duplicate URLs.")
for page in PAGES:
    if not any(url.endswith("/" + page) for url in urls):
        raise SystemExit(f"Sitemap does not include {page}.")

if 'property="og:title"' not in index or 'name="robots"' not in index:
    raise SystemExit("Homepage social/robots metadata is missing.")
if 'href="articles/${a.id}/"' not in index or "h.href='articles/'+arts[0].id+'/'" not in index:
    raise SystemExit("Article discovery links must point to crawlable static article pages.")

if "trackPageView(h,a)" not in index or "/api/analytics/pageview" not in index:
    raise SystemExit("SPA pageview tracking is missing.")
privacy = (SITE / "privacy.html").read_text(encoding="utf-8")
if "month-rotating SHA-256 hash" not in privacy or "90 days" not in privacy:
    raise SystemExit("Privacy notice does not disclose pageview analytics retention and hashing.")

print(f"Publication readiness checks passed: {len(PAGES)} pages, {len(urls)} sitemap URLs.")
