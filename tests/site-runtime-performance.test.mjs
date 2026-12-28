import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Script } from 'node:vm';

const site=fs.readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
const shim=fs.readFileSync(new URL('../site/nx-shim.js',import.meta.url),'utf8');
const community=site.slice(site.indexOf('async function pgCommunity()'),site.indexOf('async function pgSocial()'));
const observer=site.slice(site.indexOf('/* authentic art:'),site.indexOf('/* auto-update:'));
const route=site.slice(site.indexOf('function route(){'),site.indexOf("addEventListener('hashchange'"));
const refresh=site.slice(site.indexOf('/* auto-update:'),site.indexOf('\nroute();'));

test('community view uses one combined Community request instead of per-article comment fan-out',()=>{
  assert.match(community,/api\('\/community\/page'\)/);
  assert.match(community,/most_discussed/);
  assert.match(community,/article_id/);
  assert.doesNotMatch(community,/A\.slice\(0,10\)\.map\(a=>api\('\/articles\//);
});

test('DOM observer only schedules art/background work when relevant nodes are inserted',()=>{
  assert.match(observer,/record\.addedNodes/);
  assert.match(observer,/hasAdded\(node,'\.ci\[data-an\]'\)/);
  assert.match(observer,/hasAdded\(node,'\[data-bg\]'\)/);
  assert.doesNotMatch(observer,/new MutationObserver\(\(\)=>\{clearTimeout\(ft\)/);
});

test('home-only news previews are not fetched during deep-link page loads',()=>{
  assert.match(route,/if\(!h\).*homeNews\(\);return/s);
  assert.doesNotMatch(refresh,/document\.addEventListener\('visibilitychange',soft\);homeNews\(\)/);
  assert.match(refresh,/softBusy/);
});

test('shared NX shim remains syntactically valid',()=>{
  assert.doesNotThrow(()=>new Script(shim));
});

test('main inline application script remains syntactically valid',()=>{
  const inline=[...site.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m=>m[1]).filter(Boolean);
  assert.ok(inline.length);
  assert.doesNotThrow(()=>new Script(inline.at(-1)));
});

test('manga GraphQL requests reuse the shared cached and in-flight AniList client',()=>{
  assert.match(shim,/graphql:\(query,variables,ttl=600\)=>gql\(query,variables,ttl\)/);
  assert.match(site,/async function mangaGraphql\(query,variables,ttl=600\)/);
  assert.match(site,/window\.NX\.graphql\(query,variables,ttl\)/);
});

test('anime and manga search results ignore stale responses after newer input',()=>{
  const animeBrowse=site.slice(site.indexOf('function pgBrowse()'),site.indexOf('async function pgTrending()'));
  const mangaBrowse=site.slice(site.indexOf('async function pgMangaBrowse()'),site.indexOf('async function pgManga(id)'));
  assert.match(animeBrowse,/searchRevision\+\+/);
  assert.match(animeBrowse,/revision!==searchRevision/);
  assert.match(mangaBrowse,/searchRevision\+\+/);
  assert.match(mangaBrowse,/revision!==searchRevision/);
});
