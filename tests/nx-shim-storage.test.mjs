import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const shim=fs.readFileSync(new URL('../site/nx-shim.js',import.meta.url),'utf8');

test('localStorage quota recovery clears disposable API caches without deleting user data',()=>{
  assert.match(shim,/x\.startsWith\('nx:'\)&&!x\.startsWith\('nx:mine'\)&&!x\.startsWith\('nx:voted:'\)/);
  assert.match(shim,/const mine=id=>lsget\('nx:mine'/);
});
