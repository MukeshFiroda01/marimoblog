"""Filesystem helpers for the static article export."""
from __future__ import annotations

import os
from collections.abc import Mapping


def prune_stale_article_files(article_dir: str, current_files: Mapping[str, object]) -> list[str]:
    """Delete obsolete JSON snapshots, including all snapshots after an empty export.

    current_files is the mapping built from the latest successful Worker export.
    Its keys are relative paths such as a/123.json. Only JSON files are managed;
    unrelated files are deliberately preserved.
    """
    os.makedirs(article_dir, exist_ok=True)
    keep = {os.path.basename(path) for path in current_files}
    removed: list[str] = []
    for name in os.listdir(article_dir):
        path = os.path.join(article_dir, name)
        if name.endswith(".json") and name not in keep and os.path.isfile(path):
            os.remove(path)
            removed.append(name)
    return sorted(removed)
