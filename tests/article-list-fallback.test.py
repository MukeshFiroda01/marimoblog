import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
SHIM = (ROOT / "site" / "nx-shim.js").read_text(encoding="utf-8")
INDEX = (ROOT / "site" / "index.html").read_text(encoding="utf-8")

start = SHIM.find("async function articleList(){")
end = SHIM.find("\n}\n", start)
if start < 0 or end < 0:
    raise SystemExit("Article-list fallback helper is missing or unterminated.")
helper = SHIM[start:end + 3]
checks = [
    ("non-empty boot list", "B&&valid(B.articles)&&B.articles.length" in helper),
    ("static article-list fallback", "artData()" in helper and "valid(d.list)" in helper),
    ("Worker fallback", "worker('/articles')" in helper),
    ("malformed remote response rejection", "valid(remote)" in helper),
    ("safe positive article IDs", "Number.isSafeInteger(Number(a.id))" in helper and "Number(a.id)>0" in helper),
    ("title validation", "typeof a.title==='string'" in helper),
    ("articles route uses fallback", "if(path==='/articles'&&isGet(o))return articleList();" in SHIM),
    ("article page consumes API list", "const A=await api('/articles'),N=await Promise.all(A.map(cnt));" in INDEX),
]
failed = [name for name, ok in checks if not ok]
if failed:
    raise SystemExit("Article list contract failed: " + ", ".join(failed))
print(f"Article list fallback checks passed: {len(checks)}.")
