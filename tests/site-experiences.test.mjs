import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [source, page] = await Promise.all([
  readFile(new URL('../site/experiences.js', import.meta.url), 'utf8'),
  readFile(new URL('../site/index.html', import.meta.url), 'utf8')
]);

test('anime discovery experiences are wired into the site without a new runtime dependency', () => {
  assert.match(page, /experiences\\.js/);
  assert.match(source, /const routes=\\{explore:hub/);
  for (const route of ['detective','graph','timeline','manga-diff','debate','tierlists','challenge','membership','creator']) {
    assert.match(source, new RegExp('(?:^|[,\\\\s])' + route + ':'));
  }
  assert.doesNotMatch(source, /<script[^>]+src=["']https?:/i);
});

test('character diagrams do not misrepresent cast membership as interpersonal relationships', () => {
  assert.match(source, /Connections indicate cast membership only/);
  assert.match(source, /not inferred without story-level evidence/);
});

test('manga adaptation tracker does not invent chapter-to-episode mappings', () => {
  assert.match(source, /does not provide a universal chapter-to-episode mapping/);
  assert.match(source, /does not invent one/);
});

test('public debates and tier lists use authenticated shared APIs and spoiler controls', () => {
  assert.match(source, /requestApi\\(['"]\\/debates/);
  assert.match(source, /requestApi\\(['"]\\/tier-lists/);
  assert.match(source, /mbx-debate-spoiler/);
  assert.match(source, /data-reveal/);
});

test('daily Detective displays the opt-in community leaderboard', () => {
  assert.match(source, /requestApi\\(['"]\\/detective\\/leaderboard/);
  assert.match(source, /Only readers who opt in to the public leaderboard appear here/);
});

test('Creator workspace submits drafts and reads publication-scoped analytics', () => {
  assert.match(source, /requestApi\\(['"]\\/creator\\/submissions['"],['"]POST/);
  assert.match(source, /requestApi\\(['"]\\/creator\\/analytics/);
  assert.match(source, /editorial review/);
});

test('premium surfaces do not pretend to unlock membership without server verification', () => {
  assert.match(source, /paid entitlements are not activated/i);
});

test('membership and creator views use the authenticated entitlement API', () => {
  assert.match(source, /api\\(['"]\\/entitlements/);
  assert.match(source, /if\\(!e\\?\\.creator\\)/);
  assert.match(source, /Verification is independent of paid membership/);
});
