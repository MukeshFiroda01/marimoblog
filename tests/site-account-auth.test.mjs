import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

const page = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const config = readFileSync(new URL('../site/config.js', import.meta.url), 'utf8');
const callback = readFileSync(new URL('../site/auth-callback.html', import.meta.url), 'utf8');
const passwordReset = readFileSync(new URL('../site/password-reset.html', import.meta.url), 'utf8');
const callbackScript = callback.slice(callback.lastIndexOf('<script>') + 8).split('</script>')[0];

async function executeConfirmationCallback({ url = 'https://example.supabase.co', key = 'sb_publishable_test', session = { user: { id: 'test-user' } }, error = null, sdkAvailable = true, authType = 'signup' } = {}) {
  const status = { textContent: '' };
  const link = { hidden: true };
  let redirect = null;
  let clientOptions = null;
  const supabase = sdkAvailable ? {
    createClient: (projectUrl, publishableKey, options) => {
      clientOptions = { projectUrl, publishableKey, options };
      return { auth: { getSession: async () => ({ data: { session }, error }) } };
    }
  } : undefined;
  const context = {
    window: { NX_AUTH_URL: url, NX_AUTH_KEY: key, supabase },
    document: { getElementById: id => id === 'status' ? status : link },
    location: { hash: '#access_token=test&type=' + authType, search: '', replace: value => { redirect = value; } },
    URLSearchParams
  };
  new Script(callbackScript).runInNewContext(context);
  await new Promise(resolve => setImmediate(resolve));
  return { status, link, redirect, clientOptions };
}


test('account route is reachable from primary navigation and SPA routing', () => {
  assert.ok(page.includes('href="#/account"'));
  assert.ok(page.includes('account:pgAccount'));
  assert.ok(page.includes('quiz:pgQuiz'));
  assert.ok(page.includes('href="#/quiz"'));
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


test('email confirmation uses a dedicated callback that avoids the SPA hash route', () => {
  assert.ok(page.includes("+'auth-callback.html'"));
  assert.ok(callback.includes('detectSessionInUrl:true'));
  assert.ok(callback.includes('client.auth.getSession()'));
  assert.ok(callback.includes("authType==='recovery'?'./password-reset.html':'./#/account'"));
  const inline = [...callback.matchAll(/<script>([\s\S]*?)<\/script>/g)].at(-1)?.[1];
  assert.ok(inline);
  assert.doesNotThrow(() => new Script(inline));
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


test('the complete public SPA inline script parses', () => {
  const inline = [...page.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
    .map(match => match[1])
    .filter(Boolean);
  assert.ok(inline.length > 0);
  assert.doesNotThrow(() => new Script(inline.at(-1)));
});

test('Supabase SDK load failures clear the cached promise so readers can retry', () => {
  assert.ok(page.includes("authClientPromise=null;reject(new Error('Authentication library did not initialize.'))"));
  assert.ok(page.includes("authClientPromise=null;reject(new Error('Could not load the sign-in service.'))"));
});

test('Supabase SDK is pinned and loaded only when account auth is opened', () => {
  assert.ok(page.includes('@supabase/supabase-js@2.121.0'));
  assert.ok(page.includes('function loadAuthSdk()'));
  assert.ok(page.includes('async function getAuthClient()'));
  assert.ok(page.includes('async function pgAccount()'));
});


test('confirmation callback restores a valid session and returns to the account route', async () => {
  const result = await executeConfirmationCallback();
  assert.equal(result.redirect, './#/account');
  assert.equal(result.link.hidden, true);
  assert.equal(result.clientOptions.options.auth.persistSession, true);
  assert.equal(result.clientOptions.options.auth.autoRefreshToken, true);
  assert.equal(result.clientOptions.options.auth.detectSessionInUrl, true);
});

test('confirmation callback exposes an expired or consumed link without redirecting', async () => {
  const result = await executeConfirmationCallback({ session: null });
  assert.equal(result.redirect, null);
  assert.equal(result.link.hidden, false);
  assert.match(result.status.textContent, /expired or already been used/i);
});

test('confirmation callback fails safely when public auth configuration is missing', async () => {
  const result = await executeConfirmationCallback({ key: '' });
  assert.equal(result.redirect, null);
  assert.equal(result.link.hidden, false);
  assert.match(result.status.textContent, /not configured/i);
});


test('account status resolves after session lookup for both signed-in and guest visitors', () => {
  assert.ok(page.includes("status.textContent=data.session?'Signed in.':'You are browsing as a guest.'"));
  assert.ok(page.includes('Checking account configuration…'));
});

test('password reset is available from account sign-in and uses Supabase recovery', () => {
  assert.ok(page.includes('id="accountReset"'));
  assert.ok(page.includes('client.auth.resetPasswordForEmail(email,{redirectTo:redirect})'));
  assert.ok(callback.includes("'./password-reset.html'"));
  assert.ok(passwordReset.includes('client.auth.updateUser({password})'));
  assert.ok(passwordReset.includes('client.auth.getSession()'));
  assert.ok(passwordReset.includes('minlength="8"'));
});

test('confirmation callback routes password recovery separately from signup confirmation', async () => {
  const result = await executeConfirmationCallback({ authType: 'recovery' });
  assert.equal(result.redirect, './password-reset.html');
  const signup = await executeConfirmationCallback({ authType: 'signup' });
  assert.equal(signup.redirect, './#/account');
});

test('password reset page script parses and keeps guest reading independent', () => {
  const inline = [...passwordReset.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(match=>match[1]).filter(Boolean);
  assert.ok(inline.length);
  assert.doesNotThrow(()=>new Script(inline.at(-1)));
  assert.ok(page.includes('You can keep browsing without signing in.'));
});

test('reader accounts support editable display name, email and password', () => {
  assert.ok(page.includes('id="profileForm"'));
  assert.ok(page.includes("client.auth.updateUser(update)"));
  assert.ok(page.includes("client.auth.updateUser({password})"));
  assert.ok(page.includes("user.user_metadata?.display_name"));
});

test('passwordless sign-in uses the existing confirmation callback and does not create accounts', () => {
  assert.ok(page.includes("client.auth.signInWithOtp({email,options:{emailRedirectTo:redirect,shouldCreateUser:false}})"));
  assert.ok(page.includes('id="accountMagicLink"'));
});


test('signed-in profiles provide a searchable, persistent character avatar picker', () => {
  assert.ok(page.includes('id="avatarSearch"'));
  assert.ok(page.includes('Try Luffy, Loid Forger, Goku'));
  assert.ok(page.includes('https://api.tenrai.org/v1/characters?q='));
  assert.ok(page.includes('client.auth.updateUser({data:{...user.user_metadata,...values}})'));
  assert.ok(page.includes('avatar_character_id'));
  assert.ok(page.includes('avatar_character_url'));
  assert.ok(page.includes("u.hostname.endsWith('.myanimelist.net')"));
  assert.ok(page.includes('id="avatarRemove"'));
});

test('avatar image URLs are validated before profile rendering and character selection', () => {
  assert.ok(page.includes("u.protocol==='https:'"));
  assert.ok(page.includes("photo.referrerPolicy='no-referrer'"));
  assert.ok(page.includes('Character artwork is linked from the MyAnimeList catalogue'));
  assert.ok(page.includes('Rights remain with the respective owners'));
});

test('account profile edits preserve existing avatar metadata', () => {
  assert.ok(page.includes('{...user.user_metadata,display_name}'));
  assert.ok(page.includes('{...user.user_metadata,...values}'));
});
