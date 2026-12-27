"""Contract checks for SPA and generated-page analytics senders."""
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
SITE = ROOT / "site"
index = (SITE / "index.html").read_text(encoding="utf-8")
renderer = (ROOT / "scripts" / "render_publication.py").read_text(encoding="utf-8")
privacy = (SITE / "privacy.html").read_text(encoding="utf-8")

EXPECTED = {"home", "articles", "article", "news", "anime", "season", "trending", "listen", "social", "community"}
route_line = next((line for line in index.splitlines() if "const known=new Set([" in line), "")
if not route_line or "])" not in route_line:
    raise SystemExit("SPA analytics route allowlist is missing.")
route_values = route_line.split("const known=new Set([", 1)[1].split("])", 1)[0]
routes = set(re.findall(r"'([a-z]+)'", route_values))
if routes != EXPECTED:
    raise SystemExit(f"SPA route allowlist mismatch: missing={EXPECTED-routes}, extra={routes-EXPECTED}")
if "trackPageView(h,a)" not in index or "if(key===lastTrackedPage)return" not in index:
    raise SystemExit("SPA route tracking or deduplication is missing.")
if "guides:()=>pgArticles('Guide')" not in index or "reviews:()=>pgArticles('Review')" not in index:
    raise SystemExit("Guides and Reviews routes are missing.")
if "new URL(document.referrer)" not in index or "u.hostname" not in index or "credentials:'omit'" not in index:
    raise SystemExit("SPA tracking must send only a hostname and omit credentials.")
if "route:'article'" not in renderer or "content_id:{int(article['id'])}" not in renderer:
    raise SystemExit("Static article pageview tracking is missing.")
if "referrer_host:referrer" not in renderer or "credentials:'omit'" not in renderer:
    raise SystemExit("Static tracking must send a hostname and omit credentials.")
for phrase in ("Audience analytics", "fixed page-route category", "external referrer hostname", "month-rotating HMAC-SHA-256","private server-side secret","fails closed", "90 days", "not a count of individual people"):
    if phrase not in privacy:
        raise SystemExit(f"Privacy notice missing: {phrase}")
print("Pageview tracking contract passed: SPA routes, static articles and privacy disclosure.")
