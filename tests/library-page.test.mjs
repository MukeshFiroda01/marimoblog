import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html=fs.readFileSync(new URL('../site/library/index.html',import.meta.url),'utf8');
test('My Library keeps local guest storage and exposes explicit optional account sync',()=>{
  assert.match(html,/marimoblog\.reader-library\.v1/);
  assert.match(html,/id="sync"/);
  assert.match(html,/Sign in or create an optional account/);
  assert.match(html,/Sync with my account/);
  assert.match(html,/Guest mode/);
  assert.match(html,/does not delete your account-synced copy/);
  assert.match(html,/localStorage\.getItem\(KEY\)/);
});
test('My Library sync is opt-in, account authenticated and uses bounded batches',()=>{
  assert.match(html,/addEventListener\('click',sync\)/);
  assert.match(html,/Authorization:'Bearer '\+access/);
  assert.match(html,/i\+=50/);
  assert.match(html,/remote\('DELETE'/);
  assert.match(html,/reader-library\.synced-user\.v1/);
  assert.doesNotMatch(html,/fetch\(.*\/library/);
});

test('My Library inline JavaScript parses without a build dependency',()=>{
  const match=html.match(/<script>([\\s\\S]*?)<\\/script>/);
  assert.ok(match,'inline library script exists');
  assert.doesNotThrow(()=>new vm.Script(match[1]));
});
