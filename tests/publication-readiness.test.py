import pathlib
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
PAGES = [
    "about.html", "editorial-policy.html", "privacy.html",
    "terms.html", "disclosures.html", "contact.html",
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
if css.count("{") != css.count("}"):
    raise SystemExit("Legal stylesheet has unbalanced braces.")

privacy = (SITE / "privacy.html").read_text(encoding="utf-8").lower()
for required in ("supabase", "email-and-password", "monthly rotating hmac",
                 "raw ip addresses and full referrer urls are not stored",
                 "opportunistic cleanup targets events older than 90 days",
                 "not a guaranteed deletion deadline"):
    if required not in privacy:
        raise SystemExit(f"Privacy notice is missing current data practice: {required}")
if "does not offer reader accounts" in privacy or "before enabling accounts" in privacy:
    raise SystemExit("Privacy notice contains obsolete account claims.")

build_workflow = (ROOT / ".github" / "workflows" / "update.yml").read_text(encoding="utf-8")
if build_workflow.count("            site/articles") < 2 or build_workflow.count("            site/sitemap.xml") < 2:
    raise SystemExit("Generated article pages and sitemap must persist in both restore and save caches.")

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
if '\\n<meta' in index:
    raise SystemExit("Homepage metadata contains literal escaped newlines.")
if 'href="articles/${a.id}/"' not in index or "h.href='articles/'+arts[0].id+'/'" not in index:
    raise SystemExit("Article discovery links must point to crawlable static pages.")

print(f"Publication readiness checks passed: {len(PAGES)} pages, {len(urls)} sitemap URLs.")
