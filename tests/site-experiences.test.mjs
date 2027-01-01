import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const [source, page] = await Promise.all([
  readFile(new URL('../site/experiences.js', import.meta.url), 'utf8'),
  readFile(new URL('../site/index.html', import.meta.url), 'utf8')
]);

test('all discovery experiences are wired into the site without another runtime dependency', () => {
  assert.match(page, /experiences\.js/);
  for (const route of [
    'routes.debate=debateLive',
    'routes.tierlists=tierListsLive',
    'routes.detective=detectiveLive',
    'routes.graph=graphLive',
    "routes['manga-diff']=mangaDiffLive",
    'routes.timeline=timelineLive',
    'routes.creator=creatorLive',
    'routes.membership=membershipLive'
  ]) assert.ok(source.includes(route), route);
  assert.doesNotMatch(source, /<script[^>]+src=["']https?:/i);
});

test('public debates use shared APIs and per-item spoiler reveal controls', () => {
  assert.ok(source.includes("liveApi('/community/debates'"));
  assert.ok(source.includes("liveApi('/community/debate-posts/'+b.dataset.postId+'/replies?reveal_id="));
  assert.ok(source.includes('data-reveal-post='));
  assert.ok(source.includes('data-reveal-reply='));
  assert.ok(source.includes('Contains spoilers'));
});

test('tier lists support public ranked sharing, community votes and reporting', () => {
  assert.ok(source.includes("liveApi('/community/tier-lists'"));
  assert.ok(source.includes("liveApi('/community/tier-lists/'+b.dataset.vote+'/vote'"));
  assert.ok(source.includes("target_type:'TIER_LIST'"));
  assert.ok(source.includes('View ranking'));
  assert.ok(source.includes("const sharedId=Number(location.hash.slice(2).split('/')[1]||0)"));
  assert.ok(source.includes("liveApi('/community/tier-lists/'+sharedId)"));
  assert.ok(source.includes('Copy share link'));
  assert.ok(source.includes('shareUrl(sharedId)'));
});

test('Daily Detective uses server-side answers, progressive hints and an opt-in leaderboard', () => {
  assert.ok(source.includes("liveApi('/detective/daily'"));
  assert.ok(source.includes("liveApi('/detective/hint','POST'"));
  assert.ok(source.includes("liveApi('/detective/answer','POST'"));
  assert.ok(source.includes("liveApi('/detective/leaderboard'"));
  assert.ok(source.includes("liveApi('/quiz/leaderboard/opt-in','POST'"));
  assert.ok(source.includes('Editorial source'));
});

test('character relationships are sourced and not inferred from cast membership', () => {
  assert.ok(source.includes("liveApi('/anime/relationships?anime_id='"));
  assert.ok(source.includes('Connections indicate cast membership only'));
  assert.ok(source.includes('not inferred without story-level evidence'));
  assert.ok(source.includes('mbx-rel-confidence'));
  assert.ok(source.includes('Evidence:</b>'));
});

test('manga mappings and scene differences are source-backed and spoiler-scoped', () => {
  assert.ok(source.includes("liveApi('/manga/adaptations?manga_id='"));
  assert.ok(source.includes('chapter-to-episode mapping'));
  assert.ok(source.includes('does not invent one'));
  assert.ok(source.includes('Evidence: '));
  assert.ok(source.includes('x.source_license||\'license unspecified\''));
  assert.ok(source.includes('x.source_credit'));
});

test('franchise timeline shows curated in-universe order separately from release dates', () => {
  assert.ok(source.includes("liveApi('/anime/timeline?franchise_id='"));
  assert.ok(source.includes('in-universe order'));
  assert.ok(source.includes('release '));
  assert.ok(source.includes("Evidence: '+esc(x.evidence_note||'')"));
});

test('Premium graph workspace supports saved paths, deletion and 2–5 anime comparisons', () => {
  assert.ok(source.includes("liveApi('/anime/graph/paths?anime_id='"));
  assert.ok(source.includes("liveApi('/anime/graph/paths','POST'"));
  assert.ok(source.includes("liveApi('/anime/graph/paths/'+b.dataset.deletePath,'DELETE'"));
  assert.ok(source.includes("liveApi('/anime/graph/compare?anime_ids='"));
  assert.ok(source.includes('2–5 distinct valid AniList anime IDs'));
  assert.ok(source.includes('data-path-node='));
  assert.ok(source.includes('Selected path:'));
  assert.ok(source.includes("liveApi('/anime/graph/paths?anime_id='+id+'&spoiler='"));
  assert.ok(source.includes('by_type'));
  assert.ok(source.includes("&spoiler='+$('#mbx-spoiler').value"));
});

test('Creator workspace submits drafts and displays audience analytics without auto-publishing', () => {
  assert.ok(source.includes("liveApi('/creator/submissions','POST'"));
  assert.ok(source.includes("liveApi('/creator/analytics'"));
  assert.ok(source.includes('publishing is never automatic'));
  assert.ok(source.includes('Your submissions'));
});

test('membership is checked through the server-authorized entitlement API', () => {
  assert.ok(source.includes("liveApi('/entitlements')"));
  assert.ok(source.includes('No checkout or payment activation is enabled'));
});

test('character relationship graph uses verified relationship edges and AniList character portraits', () => {
  assert.ok(source.includes('image{medium}'), 'AniList character images should be requested with cast metadata');
  assert.ok(source.includes('class="mbx-relation-edge"'), 'reviewed relationship edges must be visually distinct');
  assert.ok(source.includes('class="mbx-cast-edge"'), 'cast membership must use a separate visual edge');
  assert.ok(source.includes('<image class="mbx-character-image"'), 'character portraits should render inside graph nodes');
  assert.ok(source.includes('new URL(p.image)'), 'portrait URLs must be parsed before use');
  assert.ok(source.includes('/\\.anilist\\.co$/'), 'portrait hosts must be restricted to AniList');
  assert.ok(source.includes('mbx-character-clip-'), 'portraits should be clipped to circular nodes');
  assert.ok(source.includes('mbx-graph-legend'), 'the graph must explain relationship versus cast lines');
  assert.ok(source.includes('<desc>Solid labelled lines show reviewed story relationships.'), 'the SVG needs an accessible description');
  assert.ok(source.includes('slice(0,18)'), 'the visible graph must stay bounded for readability');
});
