import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const page = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const config = readFileSync(new URL('../site/config.js', import.meta.url), 'utf8');

test('account route is reachable from primary navigation and SPA routing', () => {
  assert.ok(page.includes('href="#/account"'));
  assert.ok(page.includes('account:pgAccount'));
});

test('email sign-in and sign-up are wired to Supabase Auth', () => {
  assert.ok(page.includes('signInWithPassword({email,password})'));
  assert.ok(page.includes('client.auth.signUp({email,password,options:{emailRedirectTo:redirect}})'));
  assert.ok(page.includes('client.auth.getSession()'));
  assert.ok(page.includes('client.auth.onAuthStateChange'));
});

test('session persistence and sign-out are enabled', () => {
  assert.ok(page.includes('persistSession:true'));
  assert.ok(page.includes('autoRefreshToken:true'));
  assert.ok(page.includes('client.auth.signOut()'));
});

test('Google OAuth is explicitly gated until provider setup', () => {
  assert.ok(page.includes('window.NX_AUTH_GOOGLE?'));
  assert.ok(config.includes("window.NX_AUTH_GOOGLE=false"));
});

test('guest browsing remains available when auth is missing or fails', () => {
  assert.ok(page.includes('continue using MarimoBlog as a guest'));
  assert.ok(page.includes('Continue as guest'));
  assert.ok(page.includes('You can keep browsing without signing in.'));
});

test('browser config contains only the public Supabase URL and publishable key', () => {
  assert.match(config, /window\.NX_AUTH_URL="https:\/\/[^"]+\.supabase\.co"/);
  assert.match(config, /window\.NX_AUTH_KEY="sb_publishable_[^"]+"/);
  assert.ok(config.includes('window.NX_AUTH_GOOGLE=false'));
  assert.doesNotMatch(config, /service_role|secret[_-]?key/i);
});

test('Supabase SDK is pinned and loaded only when account auth is opened', () => {
  assert.ok(page.includes('@supabase/supabase-js@2.121.0'));
  assert.ok(page.includes('function loadAuthSdk()'));
  assert.ok(page.includes('async function getAuthClient()'));
  assert.ok(page.includes('async function pgAccount()'));
});
