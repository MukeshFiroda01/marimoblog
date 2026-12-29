"""Render crawlable article pages and a sitemap from the static article export."""
from datetime import datetime, timezone
from hashlib import sha256
from html import escape
from pathlib import Path
from urllib.parse import urlsplit
import json
import re
import shutil

STATIC_PAGES = (
    "about.html", "editorial-policy.html", "privacy.html",
    "terms.html", "disclosures.html", "contact.html", "media/", "library/",
)
STATIC_PAGES = STATIC_PAGES + ("offers.html",)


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


def _inline_markdown(value):
    source = str(value or "")
    pattern = re.compile(r"(`[^`]+`|\[[^\]]+\]\(https://[^\s)]+\)|\*\*.+?\*\*|\*[^*\n]+\*)")
    output, cursor = [], 0
    for match in pattern.finditer(source):
        output.append(escape(source[cursor:match.start()]))
        token = match.group(0)
        if token.startswith("`"):
            output.append("<code>" + escape(token[1:-1]) + "</code>")
        elif token.startswith("["):
            link = re.fullmatch(r"\[([^\]]+)\]\((https://[^\s)]+)\)", token)
            safe = False
            if link:
                try:
                    target = urlsplit(link.group(2))
                    safe = target.scheme == "https" and bool(target.hostname) and not target.username and not target.password and len(link.group(2)) <= 2048
                except ValueError:
                    safe = False
            if safe:
                output.append('<a href="' + escape(link.group(2), quote=True) + '" target="_blank" rel="noopener noreferrer">' + escape(link.group(1)) + "</a>")
            else:
                output.append(escape(token))
        elif token.startswith("**"):
            output.append("<strong>" + escape(token[2:-2]) + "</strong>")
        else:
            output.append("<em>" + escape(token[1:-1]) + "</em>")
        cursor = match.end()
    output.append(escape(source[cursor:]))
    return "".join(output)


def _markdown(body):
    chunks = re.split(r"\n\s*\n", str(body or "").strip())
    rendered = []
    for chunk in chunks:
        value = chunk.strip()
        if not value:
            continue
        fence = re.fullmatch(r"```(?:[a-z0-9_-]+)?\s*\n([\s\S]*?)\n```", value, re.I)
        if fence:
            rendered.append("<pre><code>" + escape(fence.group(1)) + "</code></pre>")
            continue
        if re.fullmatch(r"\s*(?:---|\*\*\*|___)\s*", value):
            rendered.append("<hr>")
            continue
        heading = re.fullmatch(r"(#{1,6})\s+([\s\S]+?)\s*#*", value)
        if heading:
            level = len(heading.group(1))
            rendered.append(f"<h{level}>" + _inline_markdown(heading.group(2)) + f"</h{level}>")
            continue
        lines = value.splitlines()
        unordered = [re.fullmatch(r"\s*[-*+]\s+(.+)", line) for line in lines]
        ordered = [re.fullmatch(r"\s*\d+[.)]\s+(.+)", line) for line in lines]
        if lines and all(unordered):
            rendered.append("<ul>" + "".join("<li>" + _inline_markdown(item.group(1)) + "</li>" for item in unordered) + "</ul>")
            continue
        if lines and all(ordered):
            rendered.append("<ol>" + "".join("<li>" + _inline_markdown(item.group(1)) + "</li>" for item in ordered) + "</ol>")
            continue
        if lines and all(re.match(r"\s*>\s?", line) for line in lines):
            quoted = " ".join(re.sub(r"^\s*>\s?", "", line) for line in lines)
            rendered.append("<blockquote><p>" + _inline_markdown(quoted) + "</p></blockquote>")
            continue
        rendered.append("<p>" + _inline_markdown(value).replace("\n", "<br>") + "</p>")
    return "".join(rendered)


def _json_ld(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")


def _article_html(article, canonical, base_url):
    title = str(article.get("title") or "Untitled article").strip()
    kind = str(article.get("kind") or "Article").strip()
    body = str(article.get("body") or "")
    created = _date(article.get("created"))
    description = re.sub(r"[*`#_\[\]()]+", "", re.sub(r"\s+", " ", body)).strip()[:190] or f"{kind} from MarimoBlog."
    schema = {
        "@context": "https://schema.org", "@type": "BlogPosting",
        "headline": title, "description": description,
        "datePublished": created or None, "dateModified": created or None,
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
<meta name="robots" content="index,follow"><title>{escape(title)} — MarimoBlog</title>
<meta name="description" content="{escape(description, quote=True)}">
<link rel="canonical" href="{escape(canonical, quote=True)}">
<meta property="og:type" content="article"><meta property="og:site_name" content="MarimoBlog">
<meta property="og:title" content="{escape(title, quote=True)}"><meta property="og:description" content="{escape(description, quote=True)}">
<meta property="og:url" content="{escape(canonical, quote=True)}"><meta name="twitter:card" content="summary">
<script type="application/ld+json">{_json_ld(schema)}</script>
<link rel="stylesheet" href="../../legal.css"></head><body><main class="wrap">
<a class="brand" href="../../index.html#/">marimo<span>blog</span></a>
<nav class="nav"><a href="../../index.html#/">Home</a><a href="../../index.html#/articles">Articles</a><a href="../../index.html#/news">News</a><a href="../../index.html#/community">Community</a></nav>
<article><div class="eyebrow">{escape(kind)}</div><h1>{escape(title)}</h1><p class="muted">MarimoBlog Editorial · {time_html}</p>
<p><button type="button" data-save-article data-title="{escape(title, quote=True)}" data-url="./" aria-pressed="false">Save to My Library</button></p>
<div class="article-body">{_markdown(body)}</div></article>
<section class="panel"><b>Join the discussion</b><p>Read comments or add your perspective on MarimoBlog.</p><a href="{escape(discussion, quote=True)}">Open article discussion →</a></section>
<script defer src="../../save-article.js"></script>
<footer class="foot"><a href="../../media/">Media Hub</a><a href="../../library/">My Library</a><a href="../../about.html">About</a><a href="../../editorial-policy.html">Editorial policy</a><a href="../../privacy.html">Privacy</a><a href="../../terms.html">Terms</a><a href="../../disclosures.html">Disclosures</a><a href="../../contact.html">Contact</a></footer>
</main></body></html>"""


def _write_if_changed(path, content):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.is_file() and path.read_text(encoding="utf-8") == content:
        return False
    path.write_text(content, encoding="utf-8")
    return True


def render_publication(site_dir, articles, base_url, authoritative=True):
    """Render crawlable pages; preserve last-good pages when the source cache is incomplete."""
    site = Path(site_dir)
    base = str(base_url or "").rstrip("/")
    parsed = urlsplit(base)
    if parsed.scheme != "https" or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
        raise ValueError("SITE_BASE_URL must be a valid HTTPS site base URL.")
    article_root = site / "articles"
    article_root.mkdir(parents=True, exist_ok=True)
    active, urls = set(), [base + "/"]
    urls.extend(base + "/" + page for page in STATIC_PAGES)
    changed, complete = False, True

    for item in articles or []:
        try:
            article_id = int(item["id"])
        except (KeyError, TypeError, ValueError):
            complete = False
            continue
        if article_id < 1:
            complete = False
            continue
        data_path = site / "data" / "a" / f"{article_id}.json"
        try:
            data = json.loads(data_path.read_text(encoding="utf-8"))
        except (OSError, UnicodeError, json.JSONDecodeError):
            complete = False
            continue
        article = data.get("article") if isinstance(data, dict) else None
        if not isinstance(article, dict) or article.get("id") != article_id or not str(article.get("title") or "").strip() or not isinstance(article.get("body"), str) or not article["body"].strip():
            complete = False
            continue
        article["id"] = article_id
        canonical = f"{base}/articles/{article_id}/"
        destination = article_root / str(article_id) / "index.html"
        changed = _write_if_changed(destination, _article_html(article, canonical, base)) or changed
        active.add(str(article_id))
        urls.append(canonical)

    can_prune = bool(authoritative and complete)
    if can_prune:
        for child in article_root.iterdir():
            if child.is_dir() and child.name.isdigit() and child.name not in active:
                shutil.rmtree(child)
                changed = True
    else:
        for child in article_root.iterdir():
            if child.is_dir() and child.name.isdigit() and (child / "index.html").is_file():
                active.add(child.name)
                urls.append(f"{base}/articles/{int(child.name)}/")

    today = datetime.now(timezone.utc).date().isoformat()
    sitemap = ['<?xml version="1.0" encoding="UTF-8"?>',
               '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for url in sorted(set(urls)):
        sitemap.append(f"<url><loc>{escape(url)}</loc><lastmod>{today}</lastmod></url>")
    sitemap.append("</urlset>")
    changed = _write_if_changed(site / "sitemap.xml", "\n".join(sitemap) + "\n") or changed
    return {"article_pages": len(active), "sitemap_urls": len(set(urls)), "changed": changed, "complete": complete}
