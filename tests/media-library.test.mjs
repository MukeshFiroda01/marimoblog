import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const media = fs.readFileSync(new URL('../site/media/index.html', import.meta.url), 'utf8');
const library = fs.readFileSync(new URL('../site/library/index.html', import.meta.url), 'utf8');
const save = fs.readFileSync(new URL('../site/save-article.js', import.meta.url), 'utf8');
const index = fs.readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const renderer = fs.readFileSync(new URL('../scripts/render_publication.py', import.meta.url), 'utf8');
const privacy = fs.readFileSync(new URL('../site/privacy.html', import.meta.url), 'utf8');
const sitemap = fs.readFileSync(new URL('../site/sitemap.xml', import.meta.url), 'utf8');

const start = media.indexOf('function safeEmbed(provider,raw)');
const end = media.indexOf('function loadPlayer()', start);
assert.ok(start >= 0 && end > start);
const context = { URL, location: { hostname: 'mukeshfiroda01.github.io' } };
vm.runInNewContext(media.slice(start, end) + '\nglobalThis.safeEmbed = safeEmbed;', context);

test('Media Hub embeds only supported HTTPS providers and canonical player URLs', () => {
  assert.equal(context.safeEmbed('youtube','https://youtu.be/dQw4w9WgXcQ'),'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(context.safeEmbed('spotify','https://open.spotify.com/track/123ABC'),'https://open.spotify.com/embed/track/123ABC');
  assert.match(context.safeEmbed('soundcloud','https://soundcloud.com/artist/track'),/^https:\/\/w\.soundcloud\.com\/player/);
  assert.match(context.safeEmbed('twitch','https://twitch.tv/example'),/^https:\/\/player\.twitch\.tv/);
  assert.equal(context.safeEmbed('youtube','https://evil.example/watch?v=dQw4w9WgXcQ'),null);
  assert.equal(context.safeEmbed('youtube','http://youtube.com/watch?v=dQw4w9WgXcQ'),null);
  assert.equal(context.safeEmbed('youtube','https://user:pass@youtube.com/watch?v=dQw4w9WgXcQ'),null);
  assert.equal(context.safeEmbed('youtube','https://youtube.com/watch?v=short'),null);
});

test('Media Hub waits for an explicit click and never auto-embeds arbitrary URLs', () => {
  assert.match(media,/id="play"/);
  assert.match(media,/addEventListener\('click',loadPlayer\)/);
  assert.match(media,/frame\.loading='lazy'/);
  assert.match(media,/frame\.referrerPolicy='strict-origin-when-cross-origin'/);
  assert.match(media,/if\(!raw\|\|raw\.length>2048\)return null/);
  assert.doesNotMatch(media,/fetch\(/);
});

test('My Library is browser-local, bounded, exportable and safe for external links', () => {
  assert.match(library,/marimoblog\.reader-library\.v1/);
  assert.match(library,/f\.size>1024\*1024/);
  assert.match(library,/slice\(0,500\)/);
  assert.match(library,/target='_blank'/);
  assert.match(library,/rel='noopener noreferrer'/);
  assert.match(library,/u\.protocol==='https:'/);
  assert.doesNotMatch(library,/fetch\(|supabase|NX_API/);
});

test('Article save buttons use delegated events and only same-origin HTTPS URLs', () => {
  assert.match(save,/document\.addEventListener\('click'/);
  assert.match(save,/target\.origin!==location\.origin/);
  assert.match(save,/target\.protocol!=='https:'/);
  assert.match(save,/slice\(0,500\)/);
  assert.match(index,/data-save-article/);
  assert.match(renderer,/data-save-article/);
});

test('Media Hub and My Library are discoverable and described in the privacy notice', () => {
  assert.match(index,/href="media\/">Media Hub/);
  assert.match(index,/href="library\/">My Library/);
  assert.match(privacy,/[Ii]tems saved to My Library/);
  assert.match(privacy,/browser then connects directly to that provider/);
  assert.match(sitemap,/\/media\//);
  assert.match(sitemap,/\/library\//);
  assert.match(renderer,/"media\/", "library\/"/);
});
