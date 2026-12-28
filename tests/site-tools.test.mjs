import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const site = fs.readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const tools = site.slice(site.indexOf('async function pgTools(){'), site.indexOf('function route(){'));

test('anime utility hub is reachable from primary navigation and route dispatch', () => {
  assert.match(site, /<a href="#\/tools">Tools<\/a>/);
  assert.match(site, /tools:pgTools/);
  assert.match(tools, /Release calendar/);
  assert.match(tools, /Watch tracker/);
  assert.match(tools, /Vibe finder/);
});

test('watch tracker is guest-first and persists bounded progress in browser storage', () => {
  assert.match(tools, /marimoblog\.watch\.v1/);
  assert.match(tools, /localStorage\.getItem/);
  assert.match(tools, /localStorage\.setItem/);
  assert.match(tools, /id="trackerStats"/);
  assert.match(tools, /st\.innerHTML/);
  assert.match(tools, /slice\(0,100\)/);
  assert.match(tools, /https:\/\/graphql\.anilist\.co/);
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
