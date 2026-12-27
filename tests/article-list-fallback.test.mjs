import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source=fs.readFileSync(new URL('../site/nx-shim.js',import.meta.url),'utf8');
const start=source.indexOf('async function articleList(){');
const end=source.indexOf('\n}',start);
assert.ok(start>=0&&end>start,'articleList implementation must exist');
const implementation=source.slice(start,end+2);

function makeArticleList({boot,staticResult,staticError,remoteResult,remoteError}={}){
  const calls={static:0,remote:0};
  const context={
    B:boot===undefined?null:boot,
    artData:async()=>{calls.static++;if(staticError)throw staticError;return staticResult},
    worker:async path=>{calls.remote++;assert.equal(path,'/articles');if(remoteError)throw remoteError;return remoteResult}
  };
  vm.runInNewContext(implementation+'\nglobalThis.__articleList=articleList;',context);
  return {run:()=>context.__articleList(),calls};
}

const article=(id,title)=>({id,title});

test('non-empty embedded boot list is preferred without network or static fallback',async()=>{
  const h=makeArticleList({boot:{articles:[article(1,'Boot article')]},staticResult:{list:[article(2,'Static')]},remoteResult:[article(3,'Remote')]});
  assert.deepEqual(await h.run(),[article(1,'Boot article')]);
  assert.deepEqual(h.calls,{static:0,remote:0});
});

test('valid non-empty static list recovers when embedded boot list is absent',async()=>{
  const h=makeArticleList({staticResult:{list:[article(2,'Static article')]},remoteResult:[article(3,'Remote')]});
  assert.deepEqual(await h.run(),[article(2,'Static article')]);
  assert.deepEqual(h.calls,{static:1,remote:0});
});

test('Worker list is used when boot and static lists are empty',async()=>{
  const h=makeArticleList({boot:{articles:[]},staticResult:{list:[]},remoteResult:[article(3,'Worker article')]});
  assert.deepEqual(await h.run(),[article(3,'Worker article')]);
  assert.deepEqual(h.calls,{static:1,remote:1});
});

test('malformed static data is rejected and a valid Worker response is used',async()=>{
  const h=makeArticleList({staticResult:{list:{id:2,title:'Not an array'}},remoteResult:[article(3,'Worker article')]});
  assert.deepEqual(await h.run(),[article(3,'Worker article')]);
  assert.deepEqual(h.calls,{static:1,remote:1});
});

test('malformed Worker data is rejected and valid cached empty list is retained',async()=>{
  const h=makeArticleList({staticResult:{list:[]},remoteResult:{articles:[article(3,'Wrong shape')]}});
  const result=await h.run();
  assert.equal(result.length,0);
  assert.deepEqual(h.calls,{static:1,remote:1});
});

test('static fetch failure still falls through to the Worker',async()=>{
  const h=makeArticleList({staticError:new Error('static 404'),remoteResult:[article(4,'Recovered remotely')]});
  assert.deepEqual(await h.run(),[article(4,'Recovered remotely')]);
  assert.deepEqual(h.calls,{static:1,remote:1});
});

test('invalid IDs and non-string titles are rejected in every source',async()=>{
  const h=makeArticleList({
    boot:{articles:[article(0,'Invalid ID')]},
    staticResult:{list:[article(5,42)]},
    remoteResult:[article('not-a-number','Invalid ID')]
  });
  const result=await h.run();
  assert.equal(result.length,0);
  assert.deepEqual(h.calls,{static:1,remote:1});
});


test('malformed embedded boot data falls through to a valid static article list',async()=>{
  const h=makeArticleList({
    boot:{articles:[article('bad','Invalid boot item')]},
    staticResult:{list:[article(6,'Static recovery')]}
  });
  assert.deepEqual(await h.run(),[article(6,'Static recovery')]);
  assert.deepEqual(h.calls,{static:1,remote:0});
});

test('valid static articles remain available when the Worker is unavailable',async()=>{
  const h=makeArticleList({
    staticResult:{list:[article(7,'Offline-safe article')]},
    remoteError:new Error('Worker unavailable')
  });
  assert.deepEqual(await h.run(),[article(7,'Offline-safe article')]);
  assert.deepEqual(h.calls,{static:1,remote:0});
});

test('article API helper prefixes the public Worker route with /api',async()=>{
  const shim=fs.readFileSync(new URL('../site/nx-shim.js',import.meta.url),'utf8');
  const start=shim.indexOf('async function worker(p,o){');
  const end=shim.indexOf('\n}',start);
  assert.ok(start>=0&&end>start,'Worker request helper must exist');
  const implementation=shim.slice(start,end+2);
  let requested='';
  const context={
    API:'https://marimoblog-api.example.workers.dev',
    fetch:async url=>{requested=url;return{ok:true,json:async()=>[]};}
  };
  vm.runInNewContext(implementation+'\nglobalThis.__worker=worker;',context);
  await context.__worker('/articles');
  assert.equal(requested,'https://marimoblog-api.example.workers.dev/api/articles');
});
