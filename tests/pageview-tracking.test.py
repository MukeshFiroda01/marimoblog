"""Contract checks for SPA and generated-page analytics senders.

These tests intentionally verify the browser payload boundary. The matching
Worker endpoint has its own validation and D1 regression suite in PR #4.
"""
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
index = (SITE / "index.html").read_text(encoding="utf-8")
renderer = (ROOT / "scripts" / "render_publication.py").read_text(encoding="utf-8")
privacy = (SITE / "privacy.html").read_text(encoding="utf-8")

EXPECTED = {
    "home", "articles", "article", "news", "anime", "season",
    "trending", "listen", "social", "community",
}

match = re.search(r"const known=new Set\(\[([^]]+)\]\)", index)
if not match:
    raise SystemExit("SPA route allowlist is missing.")
routes = set(re.findall(r"'([a-z]+)'", match.group(1)))
if routes != EXPECTED:
    raise SystemExit(f"SPA route contract mismatch: missing={EXPECTED-routes}, extra={routes-EXPECTED}")

if "trackPageView(h,a)" not in index:
    raise SystemExit("The hash router does not record route changes.")
if "if(key===lastTrackedPage)return" not in index:
    raise SystemExit("SPA pageview deduplication is missing.")
if "route:'article'&&(!Number.isInteger(id)||id<1)" not in index:
    raise SystemExit("Article detail tracking does not reject invalid IDs.")
if "new URL(document.referrer)" not in index or "u.hostname" not in index:
    raise SystemExit("SPA tracking must reduce referrers to hostnames.")
if "credentials:'omit'" not in index:
    raise SystemExit("SPA tracking must not send browser credentials.")

# The browser payload may contain only route, numeric content ID and hostname.
if re.search(r"JSON\.stringify\(\{[^}]*location\.href", index):
    raise SystemExit("SPA tracking must not send the full page URL.")
if re.search(r"JSON\.stringify\(\{[^}]*document\.referrer", index):
    raise SystemExit("SPA tracking must not send the full referrer URL.")

if "route:'article'" not in renderer or "content_id:{int(article['id'])}" not in renderer:
    raise SystemExit("Generated static article pages do not send article IDs.")
if "referrer_host:referrer" not in renderer or "new URL(document.referrer)" not in renderer:
    raise SystemExit("Generated static pages must send only the external referrer hostname.")
if "credentials:'omit'" not in renderer:
    raise SystemExit("Generated static tracking must omit credentials.")

for phrase in (
    "Audience analytics",
    "fixed page-route category",
    "external referrer hostname",
    "month-rotating SHA-256 hash",
    "90 days",
    "not a count of individual people",
):
    if phrase not in privacy:
        raise SystemExit(f"Privacy notice is missing analytics disclosure: {phrase}")

print("Pageview sender contract checks passed: 10 SPA routes, static articles and privacy disclosure.")
