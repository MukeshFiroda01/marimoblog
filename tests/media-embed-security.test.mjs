import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../site/media/index.html', import.meta.url), 'utf8');
const match = html.match(/function safeEmbed\(provider,raw\)\{[\s\S]*?\n\}\nfunction loadPlayer\(/);
assert.ok(match, 'Media Hub safeEmbed function should be present before loadPlayer');
const source = match[0].replace(/\nfunction loadPlayer\($/, '');
const safeEmbed = vm.runInNewContext('(' + source + ')', {
  URL,
  location: { hostname: 'marimoblog.example' }
});

test('accepts supported HTTPS YouTube URL forms and emits privacy-enhanced embeds', () => {
  for (const url of [
    'https://www.youtube.com/watch?v=abcdefghijk',
    'https://youtu.be/abcdefghijk',
    'https://youtube.com/embed/abcdefghijk',
    'https://m.youtube.com/shorts/abcdefghijk',
    'https://youtube.com/live/abcdefghijk'
  ]) assert.equal(safeEmbed('youtube', url), 'https://www.youtube-nocookie.com/embed/abcdefghijk');
});

test('rejects insecure URLs, credentials, deceptive hosts and malformed YouTube paths', () => {
  for (const url of [
    'http://youtube.com/watch?v=abcdefghijk',
    'https://user:secret@soundcloud.com/artist/track',
    'https://youtube.com.attacker.invalid/watch?v=abcdefghijk',
    'https://youtube.com.evil/watch?v=abcdefghijk',
    'https://youtu.be/abcdefghijk/extra',
    'https://youtube.com/embed/abcdefghijk/extra',
    'https://youtube.com/watch?v=short'
  ]) assert.equal(safeEmbed('youtube', url), null);
  assert.equal(safeEmbed('soundcloud', 'https://user:secret@soundcloud.com/artist/track'), null);
});

test('Spotify accepts only exact supported resource paths', () => {
  assert.equal(safeEmbed('spotify', 'https://open.spotify.com/track/AbC123'), 'https://open.spotify.com/embed/track/AbC123');
  assert.equal(safeEmbed('spotify', 'https://open.spotify.com/track/AbC123/attacker'), null);
  assert.equal(safeEmbed('spotify', 'https://open.spotify.com/track/AbC123.evil'), null);
});

test('SoundCloud embeds retain only valid HTTPS provider links', () => {
  const result = safeEmbed('soundcloud', 'https://soundcloud.com/artist/track');
  assert.ok(result.startsWith('https://w.soundcloud.com/player/?url='));
  const withTracking = safeEmbed('soundcloud', 'https://soundcloud.com/artist/track?auth_token=secret&utm_source=private#fragment');
  const forwarded = new URL(withTracking).searchParams.get('url');
  assert.equal(forwarded, 'https://soundcloud.com/artist/track', 'tracking and token-like query values must not reach the third-party player');
  assert.equal(safeEmbed('soundcloud', 'https://soundcloud.com/artist/track/unsafe%2Fsegment'), null);
});

test('Twitch supports channels and VODs using the current page parent', () => {
  assert.equal(safeEmbed('twitch', 'https://www.twitch.tv/some_channel'), 'https://player.twitch.tv/?channel=some_channel&parent=marimoblog.example&muted=true');
  assert.equal(safeEmbed('twitch', 'https://www.twitch.tv/videos/123456'), 'https://player.twitch.tv/?video=v123456&parent=marimoblog.example&muted=true');
  assert.equal(safeEmbed('twitch', 'https://www.twitch.tv/videos/not-a-number'), null);
});
