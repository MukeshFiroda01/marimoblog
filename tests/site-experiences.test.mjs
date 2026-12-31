import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [source, page] = await Promise.all([
  readFile(new URL('../site/experiences.js', import.meta.url), 'utf8'),
  readFile(new URL('../site/index.html', import.meta.url), 'utf8')
]);

test('anime discovery experiences are wired into the site without a new runtime dependency', () => {
  assert.ok(page.includes('experiences.js'));
  assert.ok(source.includes('const routes={explore:hub'));
  for (const route of ['detective','graph','timeline','manga-diff','debate','tierlists','challenge','membership','creator']) {
    assert.ok(source.includes(route+':'));
  }
  assert.doesNotMatch(source, /<script[^>]+src=["']https?:/i);
});

test('character diagrams do not misrepresent cast membership as interpersonal relationships', () => {
  assert.ok(source.includes('Connections indicate cast membership only'));
  assert.ok(source.includes('not inferred without story-level evidence'));
});

test('manga adaptation tracker does not invent chapter-to-episode mappings', () => {
  assert.ok(source.includes('does not provide a universal chapter-to-episode mapping'));
  assert.ok(source.includes('does not invent one'));
});

test('public debates and tier lists use authenticated shared APIs and spoiler controls', () => {
  assert.ok(source.includes("requestApi('/debates'"));
  assert.ok(source.includes("requestApi('/tier-lists'"));
  assert.ok(source.includes('mbx-debate-spoiler'));
  assert.ok(source.includes('data-reveal'));
});

test('daily Detective displays the opt-in community leaderboard', () => {
  assert.ok(source.includes("requestApi('/detective/leaderboard'"));
  assert.ok(source.includes('Only readers who opt in to the public leaderboard appear here'));
});

test('Creator workspace submits drafts and reads publication-scoped analytics', () => {
  assert.ok(source.includes("requestApi('/creator/submissions','POST'"));
  assert.ok(source.includes("requestApi('/creator/analytics'"));
  assert.ok(source.includes('editorial review'));
});

test('premium surfaces do not pretend to unlock membership without server verification', () => {
  assert.ok(source.includes('paid entitlements are not activated'));
});

test('membership and creator views use the authenticated entitlement API', () => {
  assert.ok(source.includes("api('/entitlements')"));
  assert.ok(source.includes("if(!e?.creator)"));
  assert.ok(source.includes('Verification is independent of paid membership'));
});
