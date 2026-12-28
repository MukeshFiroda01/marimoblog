import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const page=fs.readFileSync(new URL('../site/index.html',import.meta.url),'utf8');

test('quiz hub contains daily five, unlimited practice, streaks and opt-in leaderboards',()=>{
  for(const marker of [
    '5 questions. One streak. Every day.',
    'Daily 5','Practice a round','Current streak','Best streak',
    '/api/quiz/daily','/api/quiz/daily/answer','/api/quiz/practice',
    '/api/quiz/leaderboard','/api/quiz/leaderboard/opt-in',
    'Show my display name and character avatar on the public leaderboard',
    'Practice rounds never affect rankings'
  ]) assert.ok(page.includes(marker),marker);
  assert.ok(!page.includes('const QUIZ_QUESTIONS=['),'the fixed five-question quiz should be replaced by randomized questions');
});

test('all inline JavaScript blocks in the public page parse successfully',()=>{
  const scripts=[...page.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)];
  assert.ok(scripts.length>0);
  for(const [,attrs,source] of scripts){
    if(/\\bsrc\\s*=/.test(attrs)||/application\\/ld\\+json/i.test(attrs)||!source.trim())continue;
    assert.doesNotThrow(()=>new vm.Script(source), 'inline script syntax');
  }
});
