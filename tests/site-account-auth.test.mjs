import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Script } from 'node:vm';

const page = readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const config = readFileSync(new URL('../site/config.js', import.meta.url), 'utf8');
const callback = readFileSync(new URL('../site/auth-callback.html', import.meta.url), 'utf8');
const callbackScript = callback.slice(callback.lastIndexOf('<script>') + 8).split('</script>')[0];

async function executeConfirmationCallback({ url = 'https://example.supabase.co', key = 'sb_publishable_test', session = { user: { id: 'test-user' } }, error = null, sdkAvailable = true } = {}) {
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
    location: { replace: value => { redirect = value; } }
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

test('hamburger navigation is accessible and closes after selection or Escape', () => {
  assert.ok(page.includes('id="menuToggle"'));
  assert.ok(page.includes('aria-controls="primaryNav"'));
  assert.ok(page.includes('aria-expanded="false"'));
  assert.ok(page.includes('id="primaryNav"'));
  assert.ok(page.includes("primaryNav.hidden=!open"));
  assert.ok(page.includes("e.key==='Escape'"));
  assert.ok(page.includes("primaryNav.addEventListener('click'"));
  for (const href of ['#/articles', '#/news', '#/anime', '#/season', '#/listen', '#/quiz', '#/social', '#/community', 'media/', 'library/', '#/account']) {
    assert.ok(page.includes('href="'+href+'"'), 'missing navigation destination: '+href);
  }
});
 
test('email sign-in and sign-up are wired to Supabase Auth', () => {
  assert.ok(page.includes('signInWithPassword({email,password})'));
  assert.ok(page.includes('client.auth.signInWithPassword({email,password})'));
  assert.ok(page.includes('data:{full_name:fullName,username:handle,date_of_birth:birth}'));
  assert.ok(page.includes("const setMode=next=>{mode=next;const create=mode==='signup'"));
  assert.ok(page.includes('accountName'));
  assert.ok(page.includes('accountUsername'));
  assert.ok(page.includes('accountDob'));
  assert.ok(page.includes('client.auth.signUp({email,password,options:{emailRedirectTo:redirect,data:'));
  assert.ok(page.includes('function authError(error)'));
  assert.ok(page.includes('client.auth.getSession()'));
  assert.ok(page.includes('client.auth.onAuthStateChange'));
});

test('session persistence and sign-out are enabled', () => {
  assert.ok(page.includes('persistSession:true'));
  assert.ok(page.includes('autoRefreshToken:true'));
  assert.ok(page.includes('client.auth.signOut()'));
});


test('email confirmation uses a dedicated callback that avoids the SPA hash route', () => {
  assert.ok(page.includes("new URL('auth-callback.html',location.href).href"));
  assert.ok(callback.includes('detectSessionInUrl:true'));
  assert.ok(callback.includes('client.auth.getSession()'));
  assert.ok(callback.includes("location.replace('./#/account')"));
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


test('email confirmation redirect resolves beside the current GitHub Pages index path', () => {
  assert.ok(page.includes("new URL('auth-callback.html',location.href).href"));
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


test('standalone Library page uses the shared accessible hamburger navigation and consistent compact actions', () => {
  const library = readFileSync(new URL('../site/library/index.html', import.meta.url), 'utf8');
  assert.match(library, /id="menuToggle"[^>]*aria-controls="primaryNav"/);
  assert.match(library, /id="primaryNav" aria-label="Primary" hidden/);
  assert.match(library, /function setMenu\(open\)/);
  assert.match(library, /class="btn primary"[^>]*id="export"|id="export"[^>]*class="btn primary"/);
  assert.match(library, /id="import-file"/);
  assert.match(library, /class="btn" for="import-file"/);
  assert.match(library, /class="btn danger"[^>]*id="clear"|id="clear"[^>]*class="btn danger"/);
  assert.match(library, /prefers-reduced-motion:reduce/);
  for (const href of ['#/articles', '#/news', '#/anime', '#/season', '#/listen', '#/quiz', '#/social', '#/community', '../media/', './', '#/account']) {
    assert.ok(library.includes('href="../index.html'+href+'"') || library.includes('href="'+href+'"'), 'Library navigation contains '+href);
  }
});

test('Media Hub uses the same navigation destinations and collapsible-menu behavior', () => {
  const media = readFileSync(new URL('../site/media/index.html', import.meta.url), 'utf8');
  assert.match(media, /id="menuToggle"[^>]*aria-controls="primaryNav"/);
  assert.match(media, /id="primaryNav" aria-label="Primary" hidden/);
  assert.match(media, /function setMenu\(open\)/);
  assert.match(media, /e.key==="Escape"/);
  assert.match(media, /id="play"/);
  assert.match(media, /id="save"/);
  for (const href of ['#/articles', '#/news', '#/anime', '#/season', '#/listen', '#/quiz', '#/social', '#/community', '../library/', '#/account']) {
    assert.ok(media.includes('href="../index.html'+href+'"') || media.includes('href="'+href+'"'), 'Media Hub navigation contains '+href);
  }
});


test('standalone feature page scripts parse without escaped-newline syntax errors', () => {
  for (const relative of ['../site/library/index.html', '../site/media/index.html']) {
    const html = readFileSync(new URL(relative, import.meta.url), 'utf8');
    const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)]
      .map(match => match[1]).filter(Boolean);
    assert.ok(scripts.length > 0, relative + ' contains an inline script');
    for (const source of scripts) assert.doesNotThrow(() => new Script(source), relative + ' inline script parses');
    assert.doesNotMatch(html, /\\\\n(?:const|function|let) /, relative + ' has no literal escaped newlines between statements');
  }
});


test('article Save to My Library action writes a deduplicated item to the shared browser library', () => {
  assert.ok(page.includes("const READER_LIBRARY_KEY='marimoblog.reader-library.v1'"));
  assert.ok(page.includes("event.target.closest('[data-save-article]')"));
  assert.ok(page.includes("/^articles\\/([A-Za-z0-9_-]+)\\/?$/"));
  assert.ok(page.includes("provider:'article'"));
  assert.ok(page.includes("target.hash='/articles/'+id"));
  assert.ok(page.includes("saved.url===item.url"));
  assert.ok(page.includes("localStorage.setItem(READER_LIBRARY_KEY"));
  assert.ok(page.includes("data-library-status"));
});


test('main site renders the requested horizontal primary row and vertical secondary menu', () => {
  assert.match(page, /<nav class="primary-links" aria-label="Primary navigation">/);
  assert.match(page, /id="menuToggle"[^>]*aria-controls="primaryNav"/);
  assert.match(page, /id="primaryNav" aria-label="Secondary navigation" hidden/);
  assert.match(page, /#primaryNav\{[^}]*display:flex;flex-direction:column/);
  assert.doesNotMatch(page, /class="app-sidebar"|body\\.sidebar-collapsed|body\\.sidebar-open/);
  for (const label of ['Home', 'Articles', 'Anime', 'News', 'Quiz', 'Seasonal', 'Listen', 'Social', 'Community', 'Media Hub', 'My Library', 'My Universe', 'Play &amp; Challenge', 'Account', 'Settings']) {
    assert.ok(page.includes('>'+label+'</a>') || page.includes('>'+label+'<'), 'navigation contains '+label);
  }
});

test('daily anime quiz assigns disjoint five-question sets across the 13-day cycle', () => {
  const start = page.indexOf('const QUIZ_DAILY_SETS=');
  const end = page.indexOf('async function pgQuiz()', start);
  assert.ok(start >= 0 && end > start, 'daily quiz bank exists');
  const block = page.slice(start, end);
  assert.ok(block.includes("timeZone:'Asia/Kolkata'"));
  assert.ok(block.includes('const QUIZ_DAY_IN_CYCLE='));
  assert.ok(block.includes('quizShuffled.slice(QUIZ_DAY_IN_CYCLE*5,QUIZ_DAY_IN_CYCLE*5+5)'));
  const match = block.match(/const QUIZ_DAILY_SETS=(\\[[\\s\\S]*?\\]);\\nfunction quizDay/);
  assert.ok(match, 'daily question bank is parseable');
  const sets = JSON.parse(match[1]);
  assert.equal(sets.length, 13);
  const pool = sets.flat();
  assert.equal(pool.length, 65);
  assert.equal(new Set(pool.map(q => q.q)).size, 65, 'question wording is unique');
  for (const q of pool) {
    assert.equal(q.o.length, 4);
    assert.ok(Number.isInteger(q.a) && q.a >= 0 && q.a < 4);
    assert.ok(q.q && q.why);
  }
  assert.ok(page.includes("Daily 5 — '"));
});
