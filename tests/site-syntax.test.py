import pathlib
import re
import subprocess
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
html = (ROOT / "site" / "index.html").read_text(encoding="utf-8")
scripts = re.findall(r"<script\\b([^>]*)>([\\s\\S]*?)</script\\s*>", html, re.IGNORECASE)
checked = 0
for attrs, source in scripts:
    if re.search(r"\\bsrc\\s*=", attrs, re.IGNORECASE):
        continue
    if re.search(r'type\\s*=\\s*["\\']application/ld\\+json["\\']', attrs, re.IGNORECASE):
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
