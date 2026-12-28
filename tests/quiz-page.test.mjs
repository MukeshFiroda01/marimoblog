import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const page=fs.readFileSync(new URL('../site/index.html',import.meta.url),'utf8');

test('quiz hub contains daily five, unlimited practice, streaks and opt-in leaderboards',()=>{
  for(const marker of [
    '5 questions. One streak. Every day.',
    'Daily 5','Play a practice round','Current streak','Best streak',
    '/api/quiz/daily','/api/quiz/daily/answer','/api/quiz/practice',
    '/api/quiz/leaderboard','/api/quiz/leaderboard/opt-in',
    'Show my display name and character avatar on the public leaderboard',
    'Practice rounds never affect rankings',
    'Achievement badges',
    'First clear',
    'Perfect five',
    'Progress to next anime rank',
    '/api/quiz/categories',
    'practiceCategory',
    'practiceDifficulty',
    'Any difficulty'
  ]) assert.ok(page.includes(marker),marker);
  assert.ok(!page.includes('const QUIZ_QUESTIONS=['),'the fixed five-question quiz should be replaced by randomized questions');
  for(const marker of [
    "const PRACTICE_SEEN_KEY='nx:quiz:practice-seen:v1'",
    "exclude='+encodeURIComponent(seen.join(','))",
    'rememberPracticeSeen(questions.map(q=>q.id),practiceRecycled)',
    'A fresh cycle has started'
  ]) assert.ok(page.includes(marker),marker);
});

test('all inline JavaScript blocks in the public page parse successfully',()=>{
  let cursor=0,count=0;
  while((cursor=page.indexOf('<script',cursor))>=0){
    const openEnd=page.indexOf('>',cursor),close=page.indexOf('</script>',openEnd);
    assert.ok(openEnd>cursor&&close>openEnd);
    const attrs=page.slice(cursor,openEnd),source=page.slice(openEnd+1,close);
    if(!attrs.includes('src=')&&!attrs.includes('application/ld+json')&&!attrs.includes('application/json')&&source.trim()){
      assert.doesNotThrow(()=>new vm.Script(source),'inline script syntax');
      count++;
    }
    cursor=close+9;
  }
  assert.ok(count>0);
});
