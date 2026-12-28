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


const tools = site.slice(site.indexOf('async function pgTools(){'), site.indexOf('function route(){'));

test('anime utility hub is reachable from primary navigation and route dispatch', () => {
  assert.match(site, /<a href="#\/tools">Tools<\/a>/);
  assert.match(site, /tools:pgTools/);
  assert.match(tools, /Release calendar/);
  assert.match(tools, /Watch tracker/);
  assert.match(tools, /Vibe finder/);
});

test('watch tracker is guest-first, bounded and keeps progress summaries synchronized', () => {
  assert.match(tools, /marimoblog\.watch\.v1/);
  assert.match(tools, /localStorage\.getItem/);
  assert.match(tools, /MarimoBlog does not receive them/);
  assert.match(tools, /Number\(v\.watched\)\|\|0/);
  assert.match(tools, /localStorage\.setItem/);
  assert.match(tools, /slice\(0,100\)/);
  assert.match(tools, /https:\/\/graphql\.anilist\.co/);
  assert.match(tools, /id="trackerStats"/);
  assert.match(tools, /st\.innerHTML/);
  assert.doesNotMatch(tools, /\/api\/login|ADMIN_PASSWORD|STUDIO_DB/);
});

test('release schedule converts AniList timestamps using the visitor local timezone', () => {
  assert.match(tools, /new Date\(Number\(a\.airingAt\)\*1000\)/);
  assert.match(tools, /toLocaleTimeString\(\[\],\{hour:'numeric',minute:'2-digit'\}\)/);
  assert.match(tools, /toLocaleDateString/);
});

test('vibe finder uses non-spoiler AniList tags and genre metadata', () => {
  assert.match(tools, /!x\.isMediaSpoiler/);
  assert.match(tools, /psychological/);
  assert.match(tools, /iyashikei/);
  assert.match(tools, /overpowered/);
});
