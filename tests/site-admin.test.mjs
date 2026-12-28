import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const html = fs.readFileSync(new URL('../site/admin.html', import.meta.url), 'utf8');

test('legacy public admin page is explicitly read-only', () => {
  assert.match(html, /This legacy page is read-only\./);
  assert.match(html, /private MarimoBlog Studio/);
  assert.doesNotMatch(html, /<form\b|x-admin-key|id=["']key["']/i);
  assert.doesNotMatch(html, /method\s*:\s*["'](?:POST|DELETE)["']/i);
});

test('legacy public admin page loads article data without unsafe HTML insertion', () => {
  assert.match(html, /fetch\(\(window\.NX_API\|\|''\)\+'\/api\/articles'/);
  assert.match(html, /title\.textContent=/);
  assert.match(html, /list\.append\(row\)/);
  assert.doesNotMatch(html, /\.innerHTML\s*=/);
});

test('legacy public admin inline JavaScript parses', () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
    .filter(match => !/\bsrc\s*=/i.test(match[1]))
    .map(match => match[2])
    .filter(source => source.trim());
  assert.ok(scripts.length > 0);
  for (const source of scripts) {
    const file = path.join(os.tmpdir(), 'marimoblog-admin-inline-' + process.pid + '.js');
    fs.writeFileSync(file, source);
    try {
      const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr || result.stdout);
    } finally {
      fs.rmSync(file, { force: true });
    }
  }
});
