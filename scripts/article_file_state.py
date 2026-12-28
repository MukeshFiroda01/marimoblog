"""Helpers for keeping the static article JSON snapshot aligned with articles.json."""
import json
import os


def _article_filename(article_id):
    try:
        value = int(article_id)
    except (TypeError, ValueError):
        return None
    return f"{value}.json" if value > 0 else None


def snapshot_article_files(output_dir, article_ids):
    """Read the current article-file snapshot and report missing/corrupt files."""
    directory = os.path.join(output_dir, "a")
    snapshot = {}
    missing = []
    for article_id in article_ids:
        filename = _article_filename(article_id)
        if filename is None:
            missing.append(str(article_id))
            continue
        relative = f"a/{filename}"
        try:
            with open(os.path.join(directory, filename), encoding="utf-8") as handle:
                snapshot[relative] = json.load(handle)
        except (OSError, UnicodeError, json.JSONDecodeError):
            missing.append(filename)
    return snapshot, missing


def prune_stale_article_files(output_dir, article_ids):
    """Remove orphaned article JSON files; an empty ID list removes all JSON files."""
    directory = os.path.join(output_dir, "a")
    if not os.path.isdir(directory):
        return []
    keep = {
        filename
        for article_id in article_ids
        if (filename := _article_filename(article_id)) is not None
    }
    removed = []
    for filename in os.listdir(directory):
        path = os.path.join(directory, filename)
        if filename.endswith(".json") and filename not in keep and os.path.isfile(path):
            os.remove(path)
            removed.append(filename)
    return removed


def export_response_is_authoritative(export_data):
    """Return whether the Worker response matches the full/unchanged export contract."""
    return isinstance(export_data, dict) and (
        export_data.get("unchanged") is True
        or isinstance(export_data.get("articles"), list)
    )


def should_preserve_publication(export_data, missing_article_files):
    """Keep last-good pages unless a full article payload can repair the incomplete cache."""
    return bool(missing_article_files) and not (
        isinstance(export_data, dict) and isinstance(export_data.get("articles"), list)
    )
