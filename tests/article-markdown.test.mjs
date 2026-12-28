import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../site/article-images.js", import.meta.url), "utf8");
const window = {};
vm.runInNewContext(source, {
  window,
  URL,
  document: { baseURI: "https://example.test/marimoblog/" },
  location: { origin: "https://example.test" }
});

test("browser article renderer supports safe Markdown blocks and inline formatting", () => {
  const rendered = window.NX_articleImages([
    "## A useful section",
    "A **bold point**, an *emphasis*, and \x60safe_code\x60.",
    "- First item\n- Second item with **detail**",
    "1. Step one\n2. Step two",
    "> A quoted observation.",
    "Read [the source](https://example.test/reference).",
    "<script>alert(1)</script> [bad](javascript:alert(1))"
  ].join("\n\n"));
  assert.match(rendered.body, /<h2>A useful section<\/h2>/);
  assert.match(rendered.body, /<strong>bold point<\/strong>/);
  assert.match(rendered.body, /<em>emphasis<\/em>/);
  assert.match(rendered.body, /<code>safe_code<\/code>/);
  assert.match(rendered.body, /<ul><li>First item<\/li><li>Second item with <strong>detail<\/strong><\/li><\/ul>/);
  assert.match(rendered.body, /<ol><li>Step one<\/li><li>Step two<\/li><\/ol>/);
  assert.match(rendered.body, /<blockquote><p>A quoted observation\.<\/p><\/blockquote>/);
  assert.match(rendered.body, /href="https:\/\/example\.test\/reference"/);
  assert.match(rendered.body, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(rendered.body, /<script>alert\(1\)<\/script>/);
  assert.match(rendered.body, /\[bad\]\(javascript:alert\(1\)\)/);
  assert.doesNotMatch(rendered.body, /href="javascript:/);
});

test("browser article renderer rejects malformed HTTPS Markdown links", () => {
  const rendered = window.NX_articleImages(
    "Read [bad port](https://images.example.test:invalid/path) and " +
    "[malformed host](https://[broken/path)."
  );
  assert.doesNotMatch(rendered.body, /<a href="https:\/\/images\.example\.test:invalid/);
  assert.doesNotMatch(rendered.body, /<a href="https:\/\/\[broken/);
  assert.match(rendered.body, /\[bad port\]\(https:\/\/images\.example\.test:invalid\/path\)/);
  assert.match(rendered.body, /\[malformed host\]\(https:\/\/\[broken\/path\)/);
});

test("browser article renderer rejects malformed image hosts and ports", () => {
  const rendered = window.NX_articleImages(
    "![Malformed host](https://[broken/path.jpg)\n\n" +
    "![Invalid port](https://images.example.test:invalid/bad.jpg)"
  );
  assert.doesNotMatch(rendered.body, /<img\b/);
  assert.match(rendered.body, /Malformed host/);
  assert.match(rendered.body, /Invalid port/);
});

test("browser article renderer escapes image alt text and captions", () => {
  const rendered = window.NX_articleImages(
    '![<img src=x onerror=alert(1)>](https://images.example.test/a.webp "caption <svg onload=alert(1)>")'
  );
  assert.match(rendered.body, /alt="&lt;img src=x onerror=alert\(1\)&gt;"/);
  assert.match(rendered.body, /<figcaption>caption &lt;svg onload=alert\(1\)&gt;<\/figcaption>/);
  assert.doesNotMatch(rendered.body, /<img src=x onerror=/);
  assert.doesNotMatch(rendered.body, /<svg onload=/);
});
