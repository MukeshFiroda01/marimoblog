import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const site = fs.readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const section = site.slice(site.indexOf('async function pgArticles()'), site.indexOf('async function pgArticle(id)'));

test('article search and sort controls are accessible and client-side', () => {
  assert.match(section, /id="articleSearch" type="search" aria-label="Search articles"/);
  assert.match(section, /id="articleSort" aria-label="Sort articles"/);
  assert.match(section, /id="articleResultCount" aria-live="polite"/);
  assert.match(section, /addEventListener\('input'/);
  assert.match(section, /addEventListener\('change'/);
  assert.match(section, /\.toLowerCase\(\)\.includes\(q\)/);
  assert.match(section, /sort==='discussed'/);
  assert.match(section, /sort==='az'/);
});

test('search, sort and category changes reset pagination and retain bounded pages', () => {
  assert.match(section, /e=>\{q=e\.target\.value\.trim\(\)\.toLowerCase\(\);draw\(1\)\}/);
  assert.match(section, /e=>\{sort=e\.target\.value;draw\(1\)\}/);
  assert.match(section, /k=e\.dataset\.k;draw\(1\)/);
  assert.match(section, /L\.slice\(\(pg-1\)\*12,pg\*12\)/);
});

test('comment counts stay aligned with every article in the result list', () => {
  assert.match(section, /N=await Promise\.all\(A\.map\(cnt\)\)/);
  assert.doesNotMatch(section, /A\.slice\(0,12\)\.map\(cnt\)/);
});
