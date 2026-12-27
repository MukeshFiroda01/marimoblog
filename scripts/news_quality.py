"""Conservative, non-destructive clustering for overlapping news headlines.

Items remain independently readable and retain their original source links. The
annotation is a review aid, not a factual assertion that two reports are identical.
"""
from __future__ import annotations

import hashlib
import html
import re
import unicodedata

_STOP = {
    "the", "and", "for", "with", "from", "into", "onto", "over", "under",
    "about", "after", "before", "when", "what", "who", "how", "why",
    "its", "their", "this", "that", "these", "those", "are", "was",
    "were", "has", "have", "had", "will", "can", "new",
}


def _normalised_title(value: object) -> str:
    text = unicodedata.normalize("NFKC", html.unescape(str(value or ""))).casefold()
    return " ".join(re.findall(r"[a-z0-9]+", text))


def _tokens(value: object) -> set[str]:
    return {token for token in _normalised_title(value).split()
            if len(token) >= 3 and token not in _STOP}


def _same_coverage(left: set[str], right: set[str]) -> bool:
    if not left or not right:
        return False
    shared = left & right
    if len(shared) < 3:
        return False
    overlap = len(shared) / min(len(left), len(right))
    jaccard = len(shared) / len(left | right)
    return overlap >= 0.72 and jaccard >= 0.28


def annotate_related_coverage(items: list[dict]) -> list[dict]:
    """Return copied items with stable coverage-cluster metadata; never drop items."""
    result = [dict(item) for item in items]
    for item in result:
        item.pop("relatedCoverageCount", None)
        item.pop("relatedCoverageGroup", None)

    news_indices = [i for i, item in enumerate(result)
                    if str(item.get("kind", "")).casefold() == "news"]
    tokens = {i: _tokens(result[i].get("title")) for i in news_indices}
    parent = {i: i for i in news_indices}

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for pos, left_index in enumerate(news_indices):
        for right_index in news_indices[pos + 1:]:
            left_title = _normalised_title(result[left_index].get("title"))
            right_title = _normalised_title(result[right_index].get("title"))
            if left_title and left_title == right_title or _same_coverage(tokens[left_index], tokens[right_index]):
                a, b = find(left_index), find(right_index)
                if a != b:
                    parent[b] = a

    groups: dict[int, list[int]] = {}
    for index in news_indices:
        groups.setdefault(find(index), []).append(index)

    for members in groups.values():
        if len(members) < 2:
            continue
        ids = sorted(str(result[i].get("id", i)) for i in members)
        group_id = hashlib.sha1("|".join(ids).encode("utf-8")).hexdigest()[:10]
        for i in members:
            result[i]["relatedCoverageCount"] = len(members)
            result[i]["relatedCoverageGroup"] = group_id
    return result
