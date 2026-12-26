"""Validate editorial draft image references and original SVG asset hygiene."""
from pathlib import Path
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
DRAFTS = sorted(path for path in (ROOT / "docs" / "launch-drafts").glob("*.md") if path.name.lower() != "readme.md")
if not DRAFTS:
    raise SystemExit("No launch drafts found.")

checked = 0
for draft in DRAFTS:
    text = draft.read_text(encoding="utf-8")
    parts = text.split("---", 2)
    if len(parts) != 3:
        raise SystemExit(f"{draft.name}: missing YAML frontmatter")
    frontmatter, body = parts[1], parts[2]
    status_match = re.search(r"(?m)^status:\\s*(?:\"([^\"]+)\"|'([^']+)'|([^\\s#]+))", frontmatter)
    status = next((value for value in status_match.groups() if value is not None), "") if status_match else ""
    if status.strip() != "draft":
        raise SystemExit(f"{draft.name}: launch content must remain explicitly marked as draft")
    if not re.search(r"(?im)^##\\s+(?:Sources?|Source notes|References)\\b", body):
        raise SystemExit(f"{draft.name}: source section is missing")
    if len(re.findall(r"https://", body)) < 2:
        raise SystemExit(f"{draft.name}: at least two source links are required")
    if not re.search(r"(?im)^##\\s+Editorial|^\\*\\*Editorial notes", body):
        raise SystemExit(f"{draft.name}: editorial/rights review notes are missing")
    paths = re.findall(r'path:\\s*"([^"]+)"', frontmatter)
    rights = re.findall(r'rights:\s*"([^"]+)"', frontmatter)
    if not paths:
        raise SystemExit(f"{draft.name}: no declared visual assets")
    if len(paths) != len(rights) or any("Original MarimoBlog" not in value for value in rights):
        raise SystemExit(f"{draft.name}: asset rights metadata is incomplete")

    image_refs = re.findall(r'!\[([^\]]*)\]\((assets/[^\s)]+)', body)
    if not image_refs:
        raise SystemExit(f"{draft.name}: no in-article image reference")
    declared = {path.removeprefix("site/") for path in paths}
    referenced = {src for _, src in image_refs}
    if not referenced.issubset(declared):
        raise SystemExit(f"{draft.name}: Markdown image references are not all declared in visual_assets")
    if any(not alt.strip() for alt, _ in image_refs):
        raise SystemExit(f"{draft.name}: image alt text is empty")

    for path in paths:
        if not path.startswith("site/assets/editorial/") or ".." in Path(path).parts:
            raise SystemExit(f"{draft.name}: asset path escapes editorial asset directory: {path}")
        asset = ROOT / path
        if not asset.is_file():
            raise SystemExit(f"{draft.name}: missing asset {path}")
        try:
            root = ET.parse(asset).getroot()
        except ET.ParseError as exc:
            raise SystemExit(f"{draft.name}: invalid SVG {path}: {exc}") from exc
        if not root.tag.endswith("svg"):
            raise SystemExit(f"{draft.name}: {path} is not an SVG")
        for element in root.iter():
            tag = element.tag.split("}")[-1].lower()
            if tag == "script":
                raise SystemExit(f"{draft.name}: script element in {path}")
            for key, value in element.attrib.items():
                if key.split("}")[-1].lower() in {"href", "src"} and value.startswith(("http://", "https://", "//")):
                    raise SystemExit(f"{draft.name}: external asset reference in {path}")
        checked += 1

print(f"Editorial asset checks passed: {len(DRAFTS)} drafts, {checked} original SVG assets.")
