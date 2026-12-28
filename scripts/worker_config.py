"""Resolve the production Worker endpoint from site/config.js for scheduled builds.

The browser config selects between production and staging at runtime. Static publishing
must always export editorial content from the production API, never from a tab's choice.
"""
import re


def get_worker_url(config_text: str) -> str:
    """Return the production API URL, supporting both dynamic and legacy configs."""
    production = re.search(
        r"""\bconst\s+productionApi\s*=\s*["'](https?://[^"']+)["']""",
        config_text,
    )
    if production:
        return production.group(1).rstrip("/")

    legacy = re.search(r"""\bNX_API\s*=\s*["'](https?://[^"']+)["']""", config_text)
    return legacy.group(1).rstrip("/") if legacy else ""
