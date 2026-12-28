"""Detect missing or damaged static article snapshots before fingerprint reuse."""
from __future__ import annotations

import json
import os


def _article_filename(article_id):
    try:
        value = int(article_id)
    except (TypeError, ValueError):
        return None
    return f"{value}.json" if value > 0 else None


def missing_article_files(output_dir, article_ids):
    """Return article snapshot filenames that must be re-fetched from the Worker."""
    directory = os.path.join(output_dir, "a")
    missing = []
    for article_id in article_ids:
        filename = _article_filename(article_id)
        if filename is None:
            missing.append(str(article_id))
            continue
        try:
            with open(os.path.join(directory, filename), encoding="utf-8") as handle:
                payload = json.load(handle)
            article = payload.get("article") if isinstance(payload, dict) else None
            if (
                not isinstance(article, dict)
                or article.get("id") != int(article_id)
                or not isinstance(article.get("title"), str)
                or not isinstance(article.get("body"), str)
            ):
                missing.append(filename)
        except (OSError, UnicodeError, json.JSONDecodeError):
            missing.append(filename)
    return missing
