import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const site = fs.readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const shim = fs.readFileSync(new URL('../site/nx-shim.js', import.meta.url), 'utf8');
const worker = fs.readFileSync(new URL('../worker/worker.js', import.meta.url), 'utf8');

test('article comments render bounded cursor pages and expose an older-comments control', () => {
  assert.match(site, /id="cmore"/);
  assert.match(site, /new URLSearchParams\(\{live:'1',limit:'30'\}\)/);
  assert.match(site, /qs\.set\('before',String\(before\)\)/);
  assert.match(site, /insertAdjacentHTML\('beforeend',html\)/);
  assert.match(site, /rows\.length<30/);
  assert.match(site, /Could not load older comments\. Please try again\./);
  assert.match(site, /status\)status\.textContent=''/);
  assert.match(site, /esc\(x\.name\)/);
  assert.match(site, /esc\(x\.text\)/);
  assert.match(site, /a\.comments=\(Number\(a\.comments\)\|\|0\)\+1/);
});

test('API shim forwards bounded comment pagination and cursor parameters', () => {
  assert.match(shim, /comments\(id,fresh,force,limit=30,before=0\)/);
  assert.match(shim, /qs\.set\('before',String\(before\)\)/);
  assert.match(shim, /limit:String\(limit\)/);
});

test('Worker comment endpoint enforces bounded limit and descending ID cursor', () => {
  assert.match(worker, /parseInt\(u\.searchParams\.get\('limit'\)\)/);
  assert.match(worker, /id<\?/);
  assert.match(worker, /order by id desc limit \?/);
  assert.match(worker, /row_number\(\) over\(partition by article_id order by id desc\)/);
  assert.match(worker, /where rn<=30/);
  assert.match(worker, /from comments where article_id in/);
  assert.match(worker, /l\.push\(\{id:r\.id,name:r\.name,text:r\.text,created:r\.created\}\)/);
});

test('static article detail payload retains the precomputed comment total', () => {
  const builder = fs.readFileSync(new URL('../scripts/build_data.py', import.meta.url), 'utf8');
  assert.match(builder, /"comments"\)\}/);
});


test('article navigation updates the document title and description, then resets metadata on route changes', () => {
  assert.match(site, /meta name="description" content=/);
  assert.match(site, /function setPageMeta\(/);
  assert.match(site, /document\.title=title===DEFAULT_PAGE_TITLE\?DEFAULT_PAGE_TITLE:/);
  assert.match(site, /setPageMeta\(a\.title\|\|DEFAULT_PAGE_TITLE,summary\|\|DEFAULT_PAGE_DESCRIPTION\)/);
  assert.match(site, /function route\(\)\{\s*setPageMeta\(\);/);
  assert.match(site, /slice\(0,180\)/);
});

test('stale article requests cannot overwrite a newer SPA route', () => {
  const article = site.slice(site.indexOf('async function pgArticle(id)'), site.indexOf('\nasync function ', site.indexOf('async function pgArticle(id)') + 1));
  assert.match(article, /const here=\(\)=>location\.hash==='#\\/article\/'\+id/);
  assert.match(article, /const a=await api\('\/articles\/'\+id\);\s*if\(!here\(\)\)return/);
  assert.match(article, /catch\(e\)\{if\(here\(\)\)V\.innerHTML=/);
});
