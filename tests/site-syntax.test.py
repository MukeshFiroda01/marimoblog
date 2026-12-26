import pathlib
import re
import subprocess
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
quiz_html = (ROOT / "site" / "quizzes" / "index.html").read_text(encoding="utf-8")
scripts = re.findall(r"<script\b([^>]*)>([\s\S]*?)</script\s*>", html, re.IGNORECASE)
scripts.extend(re.findall(r"<script\\b([^>]*)>([\\s\\S]*?)</script\\s*>", quiz_html, re.IGNORECASE))
checked = 0
for attrs, source in scripts:
    if re.search(r"\bsrc\s*=", attrs, re.IGNORECASE):
        continue
    if "application/ld+json" in attrs.lower():
        continue
    if not source.strip():
        continue
    with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as f:
        f.write(source)
        path = pathlib.Path(f.name)
    try:
        result = subprocess.run(["node", "--check", str(path)], capture_output=True, text=True)
        if result.returncode:
            raise SystemExit(result.stderr or result.stdout)
        checked += 1
    finally:
        path.unlink(missing_ok=True)
if not checked:
    raise SystemExit("No inline JavaScript blocks were checked.")
print(f"Checked {checked} inline JavaScript block(s).")

# Article discovery and detail regression guards.
article_section = html[html.find("async function pgArticles("):html.find("async function pgArticle(id)")]
article_detail = html[html.find("async function pgArticle(id)"):html.find("function pgAnime")]
required_article_features = [
    "const A=await api('/articles')",
    "N=await Promise.all(A.map(cnt))",
    'id="articleSearch"',
    'id="articleSort"',
    'id="articleResultCount"',
    'value="newest"',
    'value="discussed"',
    'value="az"',
    "a.title} ${a.excerpt||''} ${a.kind}",
    "L.slice((pg-1)*12,pg*12)",
    "pager($('#alp'),pg,Math.ceil(L.length/12)",
    "id=\"tb\"",
    "aria-pressed=",
    "Most discussed",
]
for feature in required_article_features:
    if feature not in article_section:
        raise SystemExit(f"Article discovery regression: missing {feature}")
if "Promise.all(A.map(cnt))" not in article_section:
    raise SystemExit("Most-discussed sorting must use comment counts for every loaded article.")
for feature in ["api('/articles/'+id)", "/comments?live=1", "method:'POST'", "id=\"cb\""]:
    if feature not in article_detail:
        raise SystemExit(f"Article detail regression: missing {feature}")
print("Article discovery and article detail regression guards passed.")
