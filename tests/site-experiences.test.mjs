import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [source, page] = await Promise.all([
  readFile(new URL('../site/experiences.js', import.meta.url), 'utf8'),
  readFile(new URL('../site/index.html', import.meta.url), 'utf8')
]);

test('anime discovery experiences are wired into the site without a new runtime dependency', () => {
  assert.match(page, /experiences\.js/);
  assert.match(source, /const routes=\{explore:hub/);
  for (const route of ['detective','graph','timeline','manga-diff','debate','tierlists','challenge','membership','creator']) {
    assert.match(source, new RegExp('(?:^|[,\\s])' + route + ':'));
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

test('community drafts disclose browser-local storage rather than claiming public sync', () => {
  assert.match(source, /Drafts are local and private/);
  assert.match(source, /Public voting, replies and moderation need the community backend/);
  assert.match(source, /Public sharing and community votes require the backend/);
});

test('premium surfaces do not pretend to unlock membership without server verification', () => {
  assert.match(source, /paid entitlements are not activated/i);
});

test('membership and creator views use the authenticated entitlement API', () => {
  assert.match(source, /api\('\/entitlements'\)/);
  assert.match(source, /if\(!e\?\.creator\)/);
  assert.match(source, /Verification is independent of paid membership/);
});

test('public discovery reads do not force authentication; write and private routes still require it', () => {
  assert.match(source, /needsAuth=method!=='GET'/);
  assert.match(source, /window\.watchSession\(\)/);
  assert.ok(source.includes("liveApi('/community/debates"));
  assert.ok(source.includes("liveApi('/detective/daily"));
  assert.ok(source.includes("liveApi('/anime/relationships"));
  assert.ok(source.includes("liveApi('/manga/adaptations"));
  assert.ok(source.includes("liveApi('/creator/submissions"));
});

test('community debate arguments and replies expose spoilers only after an explicit reveal', () => {
  assert.match(source, /data-reveal=/);
  assert.match(source, /Contains spoilers/);
  assert.match(source, /spoiler:f\.spoiler\?\.checked===true/);
});

test('manga mapping and franchise timeline default to spoiler-free results', () => {
  assert.match(source, /mbx-manga-spoiler[\\s\\S]*value="none"/);
  assert.match(source, /mbx-timeline-spoiler[\\s\\S]*value="none"/);
});

test('debate replies have report controls as well as spoiler reveal controls', () => {
  assert.match(source, /data-report="DEBATE_REPLY/);
  assert.match(source, /DEBATE_REPLY/);
});

test('Premium graph UI supports filtered exploration, saved-path retrieval/deletion and multi-anime comparison', () => {
  assert.ok(source.includes("liveApi('/anime/graph/paths?anime_id='"));
  assert.ok(source.includes("liveApi('/anime/graph/paths/'+b.dataset.deletePath,'DELETE'"));
  assert.ok(source.includes("liveApi('/anime/graph/compare?anime_ids='"));
  assert.ok(source.includes('2–5 distinct valid AniList anime IDs'));
  assert.ok(source.includes('mbx-rel-confidence'));
});
