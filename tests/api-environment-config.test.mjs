import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const source = fs.readFileSync(new URL("../site/config.js", import.meta.url), "utf8");
const KEY = "marimoblog-api-environment";
const PROD = "https://marimoblog-api.mukeshfiroda24.workers.dev";
const STAGE = "https://marimoblog-api-staging.mukeshfiroda24.workers.dev";
function load(search = "", store = new Map(), storageThrows = false) {
  const window = { location: { search }, sessionStorage: {
    getItem(key) { if (storageThrows) throw new Error("storage blocked"); return store.get(key) ?? null; },
    setItem(key, value) { if (storageThrows) throw new Error("storage blocked"); store.set(key, value); },
    removeItem(key) { if (storageThrows) throw new Error("storage blocked"); store.delete(key); },
  }};
  vm.runInNewContext(source, { window, URLSearchParams });
  return { window, store };
}
test("defaults to production when no staging opt-in exists", () => {
  const { window } = load();
  assert.equal(window.NX_API, PROD);
  assert.equal(window.NX_API_ENV, "production");
});
test("explicit staging opt-in selects staging and persists only in this tab", () => {
  const { window, store } = load("?mb_env=staging");
  assert.equal(window.NX_API, STAGE);
  assert.equal(window.NX_API_ENV, "staging");
  assert.equal(store.get(KEY), "staging");
});
test("staging selection survives same-tab navigation without query parameter", () => {
  const { window } = load("", new Map([[KEY, "staging"]]));
  assert.equal(window.NX_API, STAGE);
});
test("explicit production opt-out clears staging selection", () => {
  const store = new Map([[KEY, "staging"]]);
  const { window } = load("?mb_env=production", store);
  assert.equal(window.NX_API, PROD);
  assert.equal(store.has(KEY), false);
});
test("unknown query values cannot enable staging", () => {
  const { window } = load("?mb_env=staging-ish");
  assert.equal(window.NX_API, PROD);
});
test("blocked browser storage fails closed to production", () => {
  const { window } = load("?mb_env=staging", new Map(), true);
  assert.equal(window.NX_API, PROD);
  assert.equal(window.NX_API_ENV, "production");
});
