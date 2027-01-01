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

test('article category tabs bind all matching anchors with querySelectorAll', () => {
  assert.ok(section.includes("$$('#tb a').forEach"));
  assert.doesNotMatch(section, /(?<!\\$)\\$\\('#tb a'\\)\\.forEach/);
});

test('article list validates static export shape and falls back to the live Worker', () => {
  const shim = fs.readFileSync(new URL('../site/nx-shim.js', import.meta.url), 'utf8');
  assert.ok(shim.includes('if(B&&Array.isArray(B.articles)&&B.articles.length)return B.articles'));
  assert.match(shim, /const cached=await artData\(\);if\(Array\.isArray\(cached&&cached\.list\)\)return cached\.list/);
  assert.match(shim, /const rows=await worker\('\/articles'\)/);
  assert.match(shim, /if\(!Array\.isArray\(rows\)\)throw new Error\('invalid article list response'\)/);
});

test('primary navigation has five horizontal destinations followed by the hamburger', () => {
  const start = site.indexOf('<nav class="primary-links" aria-label="Primary navigation">');
  const end = site.indexOf('</nav>', start);
  assert.ok(start >= 0 && end > start, 'primary navigation row exists');
  const row = site.slice(start, end);
  const labels = row.split('<a ').slice(1).map(part => part.slice(part.indexOf('>') + 1, part.indexOf('</a>')));
  assert.deepEqual(labels, ['Home', 'Articles', 'Anime', 'News', 'Quiz']);
  assert.ok(row.indexOf('>Quiz</a>') < row.indexOf('<button class="menu-toggle" id="menuToggle"'), 'hamburger follows Quiz');
  assert.match(site, /\.primary-links \.menu-toggle\{[^}]*position:sticky;right:0/);
  assert.match(site, /id="menuToggle"[^>]*aria-controls="primaryNav"[^>]*aria-expanded="false"/);
  assert.doesNotMatch(site, /class="app-sidebar"/);
  assert.doesNotMatch(site, /body\.sidebar-collapsed|body\.sidebar-open/);
});


test('route navigation updates all primary and secondary links safely', () => {
  assert.match(site, /\$\$\('\.primary-links a, #primaryNav a'\)\.forEach/);
  assert.doesNotMatch(site, /(?<!\$)\$\('\.primary-links a, #primaryNav a'\)\.forEach/);
});

test('hamburger menu contains the ten secondary destinations in one vertical column', () => {
  const start = site.indexOf('<div class="app-menu" id="primaryNav"');
  const end = site.indexOf('</div>', start);
  assert.ok(start >= 0 && end > start, 'secondary menu exists');
  const menu = site.slice(start, end);
  const labels = menu.split('<a ').slice(1).map(part => part.slice(part.indexOf('>') + 1, part.indexOf('</a>')).replaceAll('&amp;', '&'));
  assert.deepEqual(labels, ['Seasonal','Listen','Social','Community','Media Hub','My Library','My Universe','Play & Challenge','Account','Settings']);
  assert.match(site, /#primaryNav\{[^}]*display:flex;flex-direction:column/);
  assert.doesNotMatch(menu, /href="#\/quiz"/);
  assert.match(site, /primaryNav\.hidden=!open/);
  assert.match(site, /e\.key==='Escape'/);
  assert.match(site, /document\.addEventListener\('click',e=>\{if\(!document\.body\.classList\.contains\('menu-open'\)\)return/);
});

test('comment counts stay aligned with every article in the result list', () => {
  assert.match(section, /N=await Promise\.all\(A\.map\(cnt\)\)/);
  assert.doesNotMatch(section, /A\.slice\(0,12\)\.map\(cnt\)/);
});

const apiStart = site.indexOf('const LIVE=NX.live;');
const apiEnd = site.indexOf('const t=m=>', apiStart);
const apiWrapper = site.slice(apiStart, apiEnd);

test('article routes bypass the homepage-data health gate and use the static/API article resolver', () => {
  assert.match(apiWrapper, /const path=new URL\(p,'http:\/\/x'\)\.pathname/);
  assert.match(apiWrapper, /if\(path==='\/articles'\|\|path\.startsWith\('\/articles\/'\)\)return NX\.api\(p,o\)/);
  assert.ok(
    apiWrapper.indexOf("if(path==='/articles'") < apiWrapper.indexOf('if(!await LIVE)'),
    'article routes must be dispatched before the generic demo fallback'
  );
});


test('an incomplete or stale static article cache falls back to the published Worker record', () => {
  const shim = fs.readFileSync(new URL('../site/nx-shim.js', import.meta.url), 'utf8');
  const start = shim.indexOf('async function article(id){');
  const end = shim.indexOf('\nconst mine=', start);
  assert.ok(start >= 0 && end > start, 'article resolver is present');
  const resolver = shim.slice(start, end);
  assert.match(resolver, /const cached=await aFile\(id\),value=cached&&cached\.article/);
  assert.match(resolver, /Number\(value\.id\)===Number\(id\)/);
  assert.match(resolver, /typeof value\.title==='string'/);
  assert.match(resolver, /typeof value\.body==='string'&&value\.body\.trim\(\)/);
  assert.match(resolver, /return worker\('\/articles\/'\+id\)/);
  assert.match(shim, /if\(\(m=path\.match\(\/\^\\\/articles\\\/\(\\d\+\)\$\/\)\)\&\&isGet\(o\)\)return article\(m\[1\]\)/);
});
