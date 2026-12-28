import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const config = readFileSync(new URL('../site/config.js', import.meta.url), 'utf8');

test('optional account sign-in is guest-preserving and configuration-gated', () => {
  assert.match(page, /account:pgAccount/);
  assert.match(page, /signInWithPassword/);
  assert.match(page, /signUp/);
  assert.match(page, /signInWithOAuth/);
  assert.match(page, /continue using MarimoBlog as a guest/i);
  assert.match(page, /@supabase\\/supabase-js@2\\.121\\.0/);
  assert.match(page, /if\\(!window\\.NX_AUTH_URL\\|\\|!window\\.NX_AUTH_KEY\\)/);
  assert.match(config, /window\\.NX_AUTH_URL="https:\\/\\/[^"]+\\.supabase\\.co"/);
  assert.match(config, /window\\.NX_AUTH_KEY="sb_publishable_[^"]+"/);
  assert.match(config, /window\\.NX_AUTH_GOOGLE=false/);
  assert.doesNotMatch(config, /SUPABASE_SERVICE_ROLE|service_role\\s*=/i);
});
