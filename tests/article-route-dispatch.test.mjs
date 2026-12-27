import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html = fs.readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const start = html.indexOf('function route(){');
const end = html.indexOf("\n}\naddEventListener('hashchange',route);", start);
assert.ok(start >= 0 && end > start, 'the live hash-route dispatcher must exist');
const routeSource = html.slice(start, end + 2);

function harness(hash) {
  const calls = [];
  const context = {
    location: { hash },
    document: { documentElement: { classList: { remove() {} } } },
    home: { hidden: false },
    V: { hidden: false },
    loaded: false,
    trackPageView: (...args) => calls.push(['trackPageView', ...args]),
    $$: () => [],
    scrollTo: () => {},
    loadHome: () => calls.push(['loadHome']),
    pgArticles: (...args) => calls.push(['pgArticles', ...args]),
    pgArticle: (...args) => calls.push(['pgArticle', ...args]),
    pgAnime: (...args) => calls.push(['pgAnime', ...args]),
    pgBrowse: (...args) => calls.push(['pgBrowse', ...args]),
    pgSeason: () => calls.push(['pgSeason']),
    pgCommunity: () => calls.push(['pgCommunity']),
    pgTrending: () => calls.push(['pgTrending']),
    pgNews: (...args) => calls.push(['pgNews', ...args]),
    pgNewsList: () => calls.push(['pgNewsList']),
    pgListen: () => calls.push(['pgListen']),
    pgSocial: () => calls.push(['pgSocial'])
  };
  vm.runInNewContext(routeSource + '\nglobalThis.__route = route;', context);
  context.__route();
  return { calls, context };
}

test('the Articles navigation route dispatches to the article listing', () => {
  const { calls, context } = harness('#/articles');
  assert.ok(calls.some(x => x[0] === 'pgArticles'));
  assert.equal(context.home.hidden, true);
  assert.equal(context.V.hidden, false);
});

test('Guide and Review routes dispatch to filtered article listings', () => {
  assert.ok(harness('#/guides').calls.some(x => x[0] === 'pgArticles' && x[1] === 'Guide'));
  assert.ok(harness('#/reviews').calls.some(x => x[0] === 'pgArticles' && x[1] === 'Review'));
});

test('an article detail route passes its path ID to the detail renderer', () => {
  assert.ok(harness('#/article/42').calls.some(x => x[0] === 'pgArticle' && x[1] === '42'));
});

test('an anime route with an ID uses the anime detail renderer', () => {
  assert.ok(harness('#/anime/16498').calls.some(x => x[0] === 'pgAnime' && x[1] === '16498'));
});

test('the home route loads the homepage once and keeps the article view hidden', () => {
  const { calls, context } = harness('#/');
  assert.ok(calls.some(x => x[0] === 'loadHome'));
  assert.equal(context.home.hidden, false);
  assert.equal(context.V.hidden, true);
});

test('unknown hash routes fall back to the article listing instead of crashing', () => {
  assert.ok(harness('#/unknown-route').calls.some(x => x[0] === 'pgArticles'));
});
