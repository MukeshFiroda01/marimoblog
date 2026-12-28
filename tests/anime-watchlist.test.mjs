import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const html=fs.readFileSync(new URL('../site/index.html',import.meta.url),'utf8');
const appScript=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes("const WATCH_KEY='marimoblog.anime-watchlist.v1'"));
function runWatchHelpers(source,initial=[]){
  const store=new Map([['marimoblog.anime-watchlist.v1',JSON.stringify(initial)]]);
  const context={URL,Map,Set,Number,Date,JSON,localStorage:{getItem:key=>store.get(key)||null,setItem:(key,value)=>store.set(key,value)}};
  vm.runInNewContext(source+'\nglobalThis.__watchHelpers={watchEntries,putWatchEntries,watchCover};',context);
  return {helpers:context.__watchHelpers,store};
}

test('anime detail pages expose a local watchlist action and dedicated route',()=>{
  assert.match(html,/<a href="#\/watchlist">Watchlist<\/a>/);
  assert.match(html,/id="watchSave"/);
  assert.match(html,/watchlist:pgWatchlist/);
  assert.match(html,/Add to watchlist/);
});
test('watchlist supports statuses, search, ratings, private notes and removal',()=>{
  for(const status of ['Plan to watch','Watching','Completed','On hold','Dropped'])assert.ok(html.includes(status));
  assert.match(html,/id="watchSearch"/);
  assert.match(html,/id="watchFilter"/);
  assert.match(html,/data-field="rating"/);
  assert.match(html,/data-field="note"/);
  assert.match(html,/data-remove/);
  assert.match(html,/marimoblog\.anime-watchlist\.v1/);
});
test('watchlist stays browser-local and validates cover image origin',()=>{
  assert.match(html,/localStorage\.getItem\(WATCH_KEY\)/);
  assert.match(html,/localStorage\.setItem\(WATCH_ACTIVE_KEY/);
  assert.ok(html.includes('anilist\\.co'));
  assert.match(html,/Watchlist stays local until you choose Sync/);
});
test('main application inline JavaScript parses',()=>{
  const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]);
  const app=scripts.find(x=>x.includes("const WATCH_KEY='marimoblog.anime-watchlist.v1'"));
  assert.ok(app,'application script containing watchlist code exists');
  assert.doesNotThrow(()=>new vm.Script(app));
});

test('watchlist offers opt-in account sync, safe tombstone deletion and account-copy clearing',()=>{
  assert.match(html,/id="watchSync"/);
  assert.match(html,/id="watchSyncStatus"/);
  assert.match(html,/id="watchClearCloud"/);
  assert.match(html,/marimoblog\.anime-watchlist\.synced-user\.v1/);
  assert.match(html,/isDeleted:true/);
  assert.match(html,/async function watchSession\(/);
  assert.match(html,/async function syncWatchlist\(/);
  assert.match(html,/watchRemote\('GET'/);
  assert.match(html,/watchRemote\('POST'/);
  assert.match(html,/watchRemote\('DELETE'/);
  assert.match(html,/Sync across devices/);
  assert.match(html,/removed entries sync as deletions/i);
});
test('Supabase SDK is loaded only when a reader requests account sync',()=>{
  const app=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(x=>x[1]).find(x=>x.includes("const WATCH_KEY='marimoblog.anime-watchlist.v1'"));
  assert.ok(app);
  assert.match(app,/function loadWatchSdk\(/);
  assert.match(app,/script\.src='https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2\.121\.0'/);
  assert.match(app,/id="watchSync"/);
});

test('watchlist sync refuses an oversized local/cloud union instead of silently truncating records',()=>{
  assert.match(html,/combined\.length>1500/);
  assert.match(html,/No local data was overwritten/);
  assert.doesNotMatch(html,/function mergeWatchEntries\([\s\S]{0,500}slice\(0,1500\)/);
});

test('local watchlist sanitizer preserves deletion markers and strips invalid cover URLs',()=>{
  const start=appScript.indexOf("const WATCH_KEY='marimoblog.anime-watchlist.v1'");
  const end=appScript.indexOf("function saveWatchEntry",start);
  const {helpers}=runWatchHelpers(appScript.slice(start,end),[
    {id:11,title:'Valid anime',cover:'https://s4.anilist.co/file/cover.jpg',status:'Watching',rating:9,note:'private',isDeleted:true,updatedAt:'2026-12-28T12:00:00.123Z'},
    {id:12,title:'Unsafe cover',cover:'https://evil.example/cover.jpg',status:'Completed',rating:11,note:'x'.repeat(700)},
    {id:0,title:'Invalid ID',status:'Watching'},
    {id:13,title:'Invalid status',status:'Rewatching'}
  ]);
  const rows=helpers.watchEntries();
  assert.equal(rows.length,2);
  assert.equal(rows[0].isDeleted,true);
  assert.equal(rows[0].cover,'https://s4.anilist.co/file/cover.jpg');
  assert.equal(rows[1].cover,'');
  assert.equal(rows[1].rating,0);
  assert.equal(rows[1].note.length,500);
});
test('watchlist merge selects the newest record, including deletion markers, without truncation',()=>{
  const start=appScript.indexOf('function mergeWatchEntries(');
  const end=appScript.indexOf('\nasync function syncWatchlist',start);
  assert.ok(start>=0&&end>start);
  const context={Map,Number,Date};
  vm.runInNewContext(appScript.slice(start,end)+'\nglobalThis.mergeWatchEntries=mergeWatchEntries;',context);
  const merged=context.mergeWatchEntries([
    {id:22,title:'Old device',status:'Watching',updatedAt:'2026-12-27T12:00:00.000Z'},
    {id:22,title:'Removed',status:'Watching',isDeleted:true,updatedAt:'2026-12-28T12:00:00.123Z'},
    ...Array.from({length:1501},(_,i)=>({id:1000+i,title:'Anime '+i,status:'Watching',updatedAt:new Date(1700000000000+i).toISOString()}))
  ]);
  assert.equal(merged.length,1502);
  assert.equal(merged.find(x=>x.id===22).isDeleted,true);
});

test('two-device sync uses the correct API route and never mixes two signed-in accounts',async()=>{
  const helperStart=appScript.indexOf("const WATCH_KEY='marimoblog.anime-watchlist.v1'");
  const helperEnd=appScript.indexOf("function saveWatchEntry",helperStart);
  const syncStart=appScript.indexOf("let watchSdkPromise",helperEnd);
  const syncEnd=appScript.indexOf("function drawWatchlistItems",syncStart);
  assert.ok(helperStart>=0&&helperEnd>helperStart&&syncStart>helperEnd&&syncEnd>syncStart);
  const local=new Map([['marimoblog.anime-watchlist.v1',JSON.stringify([
    {id:901,title:'Guest-only anime',status:'Watching',rating:0,note:'guest',updatedAt:'2026-12-28T10:00:00.000Z'}
  ])]]);
  const cloud=new Map([
    ['account-A',[{id:902,title:'Account A anime',status:'Completed',rating:9,note:'A private',updatedAt:'2026-12-28T11:00:00.000Z'}]],
    ['account-B',[{id:903,title:'Account B anime',status:'Plan to watch',rating:0,note:'B private',updatedAt:'2026-12-28T12:00:00.000Z'}]]
  ]);
  const paths=[];
  const elements=new Map([
    ['#watchSync',{disabled:false}],
    ['#watchSyncStatus',{textContent:''}],
    ['#watchClearCloud',{hidden:true}],
    ['#watchSearch',{value:''}],
    ['#watchFilter',{value:''}],
    ['#watchCount',{textContent:''}],
    ['#watchItems',{innerHTML:'',querySelectorAll:()=>[]}]
  ]);
  const context={
    URL,Map,Set,Number,Date,JSON,encodeURIComponent,Promise,Error,
    localStorage:{getItem:key=>local.get(key)||null,setItem:(key,value)=>local.set(key,value),removeItem:key=>local.delete(key)},
    window:{NX_API:'https://api.example.workers.dev',NX_AUTH_URL:'https://auth.example',NX_AUTH_KEY:'public-test-key',supabase:{createClient:()=>({auth:{getSession:async()=>({data:{session:{access_token:'token-'+globalThis.currentUser,user:{id:globalThis.currentUser}}},error:null})}})}},
    document:{createElement:()=>({}),head:{append:()=>{}}},
    $:selector=>elements.get(selector),
    drawWatchlistItems:()=>{},
    fetch:async(url,options={})=>{
      const parsed=new URL(url);paths.push(parsed.pathname);
      assert.equal(parsed.pathname,'/api/watchlist');
      const user=String(options.headers?.Authorization||'').replace('Bearer token-','');
      if(options.method==='GET')return {ok:true,json:async()=>cloud.get(user)||[]};
      if(options.method==='POST'){
        const items=JSON.parse(options.body).items,rows=cloud.get(user)||[];
        for(const item of items){const old=rows.find(x=>x.id===item.id);if(!old||Date.parse(item.updatedAt)>=Date.parse(old.updatedAt)) {const next={...item};rows.splice(old?rows.indexOf(old):rows.length,old?1:0,next)}}
        cloud.set(user,rows);return {ok:true,json:async()=>({ok:true,received:items.length})};
      }
      throw Error('Unexpected request '+options.method);
    }
  };
  vm.runInNewContext(appScript.slice(helperStart,helperEnd)+appScript.slice(syncStart,syncEnd)+
    '\\nglobalThis.runSync=syncWatchlist;',context);
  context.currentUser='account-A';
  await context.runSync();
  assert.ok((cloud.get('account-A')||[]).some(x=>x.id===901),'first account should receive the guest list');
  assert.ok(local.has('marimoblog.anime-watchlist.account.v1.account-A'),'first account local copy should be account-scoped');
  context.currentUser='account-B';
  await context.runSync();
  assert.equal((cloud.get('account-B')||[]).some(x=>x.id===901),false,'guest/Account A data must not transfer to Account B');
  assert.equal((cloud.get('account-B')||[]).some(x=>x.id===902),false,'Account A cloud data must not transfer to Account B');
  assert.ok((cloud.get('account-B')||[]).some(x=>x.id===903),'Account B cloud data should remain intact');
  assert.ok(local.has('marimoblog.anime-watchlist.account.v1.account-A'),'switching accounts must preserve Account A local data');
  assert.ok(local.has('marimoblog.anime-watchlist.account.v1.account-B'),'Account B must get a separate local copy');
  context.currentUser='account-A';
  await context.runSync();
  assert.equal((cloud.get('account-A')||[]).some(x=>x.id===903),false,'Account B data must not transfer back to Account A');
  assert.ok(paths.length>=6);
  assert.ok(paths.every(x=>x==='/api/watchlist'));
});
