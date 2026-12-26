"""Render crawlable article pages and a sitemap from the static article export.

This module is deliberately side-effect free on import; build_data.py calls
render_publication() after refreshing site/data/articles.json and site/data/a/*.json.
"""
from datetime import datetime, timezone
from html import escape
import json
import re
import shutil
from pathlib import Path
from urllib.parse import urlsplit

STATIC_PAGES = (
    "about.html",
    "editorial-policy.html",
    "privacy.html",
    "terms.html",
    "disclosures.html",
    "contact.html",
    "media/",
    "library/",
)


def _date(value):
    raw = str(value or "").strip()
    if not raw:
        return ""
    try:
        parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    except ValueError:
        return ""


def _paragraphs(body):
    """Render plain paragraphs and standalone HTTPS Markdown images without disrupting prose."""
    chunks = re.split(r"\n\s*\n", str(body or "").strip())
    rendered = []
    image_pattern = re.compile(r'^!\[([^\]]*)\]\((https://[^\s)]+)(?:\s+"([^"]*)")?\)$')
    for chunk in chunks:
        part = chunk.strip()
        if not part:
            continue
        match = image_pattern.fullmatch(part)
        if match:
            alt, src, caption = match.groups()
            parsed = urlsplit(src)
            if parsed.scheme == "https" and parsed.hostname and not parsed.username and not parsed.password:
                figure = (
                    f'<figure class="article-figure"><img src="{escape(src, quote=True)}" '
                    f'alt="{escape(alt, quote=True)}" loading="lazy" decoding="async" '
                    f'referrerpolicy="no-referrer">'
                )
                if caption:
                    figure += f'<figcaption>{escape(caption)}</figcaption>'
                rendered.append(figure + "</figure>")
                continue
        rendered.append(f"<p>{escape(part)}</p>")
    return "".join(rendered)


def _json_ld(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")


def _article_html(article, canonical, base_url):
    title = str(article.get("title") or "Untitled article").strip()
    kind = str(article.get("kind") or "Article").strip()
    body = str(article.get("body") or "")
    created = _date(article.get("created"))
    description = re.sub(r"\s+", " ", body).strip()[:190]
    if not description:
        description = f"{kind} from MarimoBlog."
    schema = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "headline": title,
        "description": description,
        "datePublished": created or None,
        "dateModified": created or None,
        "author": {"@type": "Organization", "name": "MarimoBlog"},
        "publisher": {"@type": "Organization", "name": "MarimoBlog"},
        "mainEntityOfPage": canonical,
    }
    schema = {key: value for key, value in schema.items() if value is not None}
    time_html = f'<time datetime="{escape(created, quote=True)}">{escape(created[:10])}</time>' if created else ""
    discussion = f"{base_url}/index.html#/article/{int(article['id'])}"
    return f"""<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="index,follow">
<title>{escape(title)} — MarimoBlog</title>
<meta name="description" content="{escape(description, quote=True)}">
<link rel="canonical" href="{escape(canonical, quote=True)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="MarimoBlog">
<meta property="og:title" content="{escape(title, quote=True)}">
<meta property="og:description" content="{escape(description, quote=True)}">
<meta property="og:url" content="{escape(canonical, quote=True)}">
<meta name="twitter:card" content="summary">
<script type="application/ld+json">{_json_ld(schema)}</script>
<link rel="stylesheet" href="../../legal.css">\n<style>.article-body{max-width:760px;margin:28px auto;font-size:18px;line-height:1.8}.article-body p{margin:0 0 1.25em}.article-figure{margin:2rem auto;max-width:900px}.article-figure img{display:block;width:100%;height:auto;max-height:560px;object-fit:contain;border-radius:12px}.article-figure figcaption{font-size:13px;color:#777;margin-top:8px;text-align:center}</style>
</head><body><main class="wrap">
<a class="brand" href="../../index.html#/">marimo<span>blog</span></a>
<nav class="nav"><a href="../../index.html#/">Home</a><a href="../../index.html#/articles">Articles</a><a href="../../index.html#/news">News</a><a href="../../media/">Media Hub</a><a href="../../library/">My Library</a><a href="../../index.html#/community">Community</a></nav>
<article><div class="eyebrow">{escape(kind)}</div><h1>{escape(title)}</h1>
<p class="muted">MarimoBlog Editorial · {time_html}</p>\n<button type="button" data-save-article data-title="{escape(title, quote=True)}" data-url="{escape(canonical, quote=True)}">Save to My Library</button>
<div class="article-body">{_paragraphs(body)}</div>
</article>
<section class="panel"><b>Join the discussion</b><p>Read comments or add your perspective on MarimoBlog.</p><a href="{escape(discussion, quote=True)}">Open article discussion →</a></section>
<footer class="foot"><a href="../../about.html">About</a><a href="../../editorial-policy.html">Editorial policy</a><a href="../../privacy.html">Privacy</a><a href="../../terms.html">Terms</a><a href="../../disclosures.html">Disclosures</a></footer>
</main><script src="../../save-article.js" defer></script></body></html>"""


def render_publication(site_dir, articles, base_url):
    """Write static article pages and sitemap; remove stale generated article pages."""
    site = Path(site_dir)
    base = str(base_url or "").rstrip("/")
    if not base.startswith("https://"):
        raise ValueError("SITE_BASE_URL must be an HTTPS origin/base path.")
    article_root = site / "articles"
    article_root.mkdir(parents=True, exist_ok=True)
    active = set()
    urls = [base + "/"]
    urls.extend(base + "/" + page for page in STATIC_PAGES)

    for item in articles or []:
        try:
            article_id = int(item["id"])
        except (KeyError, TypeError, ValueError):
            continue
        if article_id < 1:
            continue
        data_path = site / "data" / "a" / f"{article_id}.json"
        try:
            data = json.loads(data_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            continue
        article = data.get("article") if isinstance(data, dict) else None
        if not isinstance(article, dict) or not str(article.get("title") or "").strip() or not str(article.get("body") or "").strip():
            continue
        article["id"] = article_id
        canonical = f"{base}/articles/{article_id}/"
        destination = article_root / str(article_id) / "index.html"
        destination.parent.mkdir(parents=True, exist_ok=True)
        destination.write_text(_article_html(article, canonical, base), encoding="utf-8")
        active.add(str(article_id))
        urls.append(canonical)

    for child in article_root.iterdir():
        if child.is_dir() and child.name.isdigit() and child.name not in active:
            shutil.rmtree(child)

    today = datetime.now(timezone.utc).date().isoformat()
    sitemap = ['<?xml version="1.0" encoding="UTF-8"?>',
               '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for url in sorted(set(urls)):
        sitemap.append(f"<url><loc>{escape(url)}</loc><lastmod>{today}</lastmod></url>")
    sitemap.append("</urlset>")
    (site / "sitemap.xml").write_text("\n".join(sitemap) + "\n", encoding="utf-8")
    return {"article_pages": len(active), "sitemap_urls": len(set(urls))}
