import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const site = fs.readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const start = site.indexOf('function inlineMarkdown(value)');
const end = site.indexOf('async function pgArticle(id)', start);
assert.ok(start >= 0 && end > start, 'Markdown helpers must appear before the article route');

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[char]);
const context = { esc, URL };
vm.runInNewContext(site.slice(start, end) + '\nglobalThis.renderMarkdown = renderMarkdown;', context);
const render = value => context.renderMarkdown(value);

test('renders headings, paragraphs, lists, quotes and inline formatting', () => {
  const html = render('# Heading\n\nA **bold** and *italic* word with `code`.\nSecond line.\n\n- First\n- Second\n\n> A quoted sentence.');
  assert.match(html, /<h1>Heading<\/h1>/);
  assert.match(html, /<strong>bold<\/strong>/);
  assert.match(html, /<em>italic<\/em>/);
  assert.match(html, /<code>code<\/code>/);
  assert.match(html, /Second line\.<\/p>/);
  assert.match(html, /<ul><li>First<\/li><li>Second<\/li><\/ul>/);
  assert.match(html, /<blockquote><p>A quoted sentence\.<\/p><\/blockquote>/);
});

test('renders fenced code and safe HTTPS links', () => {
  const html = render('```js\nconst value = 1;\n```\n\n[Official source](https://example.com/story)');
  assert.match(html, /<pre><code>const value = 1;<\/code><\/pre>/);
  assert.match(html, /href="https:\/\/example\.com\/story"/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test('escapes raw HTML and rejects unsafe or credential-bearing links', () => {
  const html = render('<script>alert(1)</script>\n\n[x](javascript:alert(1))\n\n[x](https://user:pass@example.com/path)');
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(html, /href="javascript:/);
  assert.doesNotMatch(html, /href="https:\/\/user:pass/);
});

test('article detail uses the safe renderer instead of treating Markdown as plain text', () => {
  const article = site.slice(end, site.indexOf('\nasync function ', end + 1));
  assert.match(article, /renderMarkdown\(a\.body\)/);
});
