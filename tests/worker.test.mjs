import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import fs from 'node:fs';
// Run from the repository root with Node 22 or newer:  node --no-warnings tests/worker.test.mjs
// Tests worker/worker.js against an in-memory SQLite copy of worker/schema.sql (no network, no Cloudflare account needed).
const REPO=new URL('../',import.meta.url).pathname;
let pass=0,fail=0;const ok=(c,m)=>{c?pass++:(fail++,console.log('  FAIL:',m))};
function mk(repo,extra={},LAT=0){const lat=()=>LAT?new Promise(r=>setTimeout(r,LAT)):0;
  return import(repo+'worker/worker.js?'+Math.random()).then(mod=>{
    const worker=mod.default,db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(repo+'worker/schema.sql','utf8'));
    const ops={reads:0,writes:0},all=[];
    const prep=sql=>{const numbered=[...sql.matchAll(/\?(\d+)/g)],normalized=numbered.length?sql.replace(/\?\d+/g,'?'):sql,st=db.prepare(normalized);let a=[];const params=()=>numbered.length?numbered.map(m=>a[Number(m[1])-1]):a;const o={bind(...x){a=x;return o},async first(){await lat();ops.reads++;return st.get(...params())??null},async all(){await lat();ops.reads++;return{results:st.all(...params())}},async run(){await lat();ops.writes++;const r=st.run(...params());return{meta:{last_row_id:Number(r.lastInsertRowid),changes:Number(r.changes)}}},_run(){const r=st.run(...params());return{meta:{changes:Number(r.changes)}}}};return o};
    const env={ADMIN_KEY:'sekret',DB:{prepare:prep,async batch(l){ops.writes+=l.length;return l.map(s=>s._run())}},...extra};
    const call=async(M,p,b,h={},raw)=>{const body=raw!==undefined?raw:(b?JSON.stringify(b):undefined);const r=await worker.fetch(new Request('https://w'+p,{method:M,headers:{'Content-Type':'application/json','CF-Connecting-IP':'1.1.1.1',...h},body}),env,{waitUntil(){}});const t=await r.text();all.push(t);let j=null;try{j=JSON.parse(t)}catch(e){}return[r.status,j,r.headers]};
    return{env,call,ops,all,db};
  });
}
const A={'x-admin-key':'sekret'};
async function suite(name,repo){
  console.log('\n== '+name);
  const fullSchema=fs.readFileSync(repo+'worker/schema.sql','utf8'),legacyDb=new DatabaseSync(':memory:');
  legacyDb.exec(fullSchema.slice(0,fullSchema.indexOf('create table if not exists polls(')));
  const migration=fs.readFileSync(repo+'worker/poll-schedule-migration.sql','utf8');
  legacyDb.exec(migration);legacyDb.exec(migration);
  const analyticsMigration=fs.readFileSync(repo+'worker/page-analytics-migration.sql','utf8');
  const analyticsDb=new DatabaseSync(':memory:');
  analyticsDb.exec(fullSchema.slice(0,fullSchema.indexOf('create table if not exists polls(')));
  analyticsDb.exec(analyticsMigration);analyticsDb.exec(analyticsMigration);
  const analyticsObjects=analyticsDb.prepare("select name from sqlite_master where type in ('table','index') and name in ('page_views','page_views_created','page_views_route_created','page_views_referrer_created','hits_by_time') order by name").all().map(x=>x.name);
  ok(analyticsObjects.join(',')==='hits_by_time,page_views,page_views_created,page_views_referrer_created,page_views_route_created','pageview migration creates its table/indexes and is idempotent on the legacy schema');
  analyticsDb.close();
  const migrated=legacyDb.prepare("select name from sqlite_master where type='table' and name in ('polls','poll_options') order by name").all().map(x=>x.name);
  const oldPollRows=legacyDb.prepare('select count(*) n from poll').get().n;
  ok(migrated.join(',')==='poll_options,polls'&&oldPollRows===3,'additive poll migration creates scheduled tables, is idempotent and preserves legacy poll rows');
  const pollNow=1800000000,seed=legacyDb.prepare("insert into polls(title,category,starts_at,ends_at,status) values(?,?,?,?,?)");
  for(let i=0;i<5000;i++){const starts=pollNow-i*120;seed.run('Plan '+i,'test',starts,starts+7200,i%4===0?'active':'closed');}
  legacyDb.exec('ANALYZE');
  const plan=legacyDb.prepare("EXPLAIN QUERY PLAN select id,title,category,ends_at from polls where status='active' and starts_at<=? and ends_at>? order by starts_at desc,id desc limit 1").all(pollNow,pollNow).map(x=>x.detail).join(' ');
  ok(plan.includes('polls_active_order')&&!/TEMP B-TREE/i.test(plan),'active poll lookup uses the ordered schedule index without a temporary sort');
  legacyDb.close();

  const upgradedDb=new DatabaseSync(':memory:');
  upgradedDb.exec("create table poll(option text primary key,votes integer default 0); create table hits(ip text,what text,t integer); insert into poll values('legacy option',7);");
  const priorScheduleSchema=fullSchema.slice(fullSchema.indexOf('create table if not exists polls('))
    .replace('create index if not exists polls_active_order on polls(status,starts_at desc,id desc,ends_at);','create index if not exists polls_active_window on polls(status,starts_at,ends_at);')
    .replace('create index if not exists poll_options_by_poll on poll_options(poll_id,position,id);','create index if not exists polls_schedule on polls(status,starts_at,ends_at);\ncreate index if not exists poll_options_by_poll on poll_options(poll_id,position,id);');
  upgradedDb.exec(priorScheduleSchema);
  upgradedDb.exec(migration);upgradedDb.exec(migration);
  const indexNames=upgradedDb.prepare("select name from sqlite_master where type='index'").all().map(x=>x.name);
  const preservedLegacy=upgradedDb.prepare("select votes from poll where option='legacy option'").get()?.votes;
  ok(indexNames.includes('polls_active_order')&&!indexNames.includes('polls_active_window')&&!indexNames.includes('polls_schedule')&&preservedLegacy===7,
    'migration replaces both prior schedule-index names, is repeatable and preserves legacy votes');
  upgradedDb.close();
  const{env,call,ops,all,db}=await mk(repo);let s,j,h;
  [s,j]=await call('GET','/api/articles');ok(s===200&&j.length===1,'list');
  [s]=await call('POST','/api/articles',{title:'t',body:'b'});ok(s===403,'publish needs key');
  // An absent or empty admin secret must never authorize an empty header.
  for(const secret of ['',undefined]){
    const extra=secret===undefined?{}:{ADMIN_KEY:secret};
    const unconfigured=await mk(repo,extra);
    [s]=await unconfigured.call('POST','/api/articles',{title:'must stay private',body:'x'});
    ok(s===403,'unconfigured admin secret fails closed ('+(secret===undefined?'missing':'empty')+')');
    const rows=unconfigured.db.prepare('select count(*) n from articles').get().n;
    ok(rows===1,'unconfigured admin secret cannot create an article');
  }
  [s,j]=await call('POST','/api/articles',{title:'Hello',body:'Body',kind:'Review',anime_id:'5'},A);ok(s===200,'publish with numeric string anime_id');const ID=j.id;
  [s,j]=await call('GET','/api/articles');ok(j.find(a=>a.id===ID).anime_id==5,'anime id stored');
  if(true){[s]=await call('POST','/api/articles',{title:'t',body:'b',anime_id:'x"><script>'},A);ok(s===400,'anime_id must be a number');[s]=await call('POST','/api/articles',{title:' ',body:'b'},A);ok(s===400,'empty title')}
  // rate limit + spoof
  for(let i=0;i<5;i++){[s]=await call('POST','/api/articles/'+ID+'/comments',{name:'a',text:'hi'+i});ok(s===200,'comment '+i)}
  [s,j]=await call('GET','/api/articles');ok(s===200&&j.find(a=>a.id===ID).comments===5,'article list includes comment counts for client-side most-discussed sorting without per-article requests');
  [s]=await call('POST','/api/articles/'+ID+'/comments',{name:'a',text:'6th'});ok(s===429,'6th limited');
  [s]=await call('POST','/api/articles/'+ID+'/comments',{name:'a',text:'spoof'},{'X-Forwarded-For':'9.9.9.9'});ok(s===429,'fake X-Forwarded-For ignored');
  [s]=await call('POST','/api/articles/'+ID+'/comments',{name:'b',text:'other'},{'CF-Connecting-IP':'2.2.2.2'});ok(s===200,'other visitor ok');
  [s]=await call('POST','/api/articles/999/comments',{name:'a',text:'x'},{'CF-Connecting-IP':'4.4.4.4'});ok(s===404,'missing article 404');
  // concurrency: 20 at once from one visitor, with a 2 ms round trip per query like a real database
  {const c2=await mk(repo,{},2);await c2.call('POST','/api/articles',{title:'T',body:'B'},A);
   const res=await Promise.all(Array.from({length:20},(_,i)=>c2.call('POST','/api/articles/1/comments',{name:'c',text:'burst'+i},{'CF-Connecting-IP':'7.7.7.7'})));
   const okc=res.filter(r=>r[0]===200).length;console.log('  20 simultaneous comments from one visitor (2 ms per query): '+okc+' accepted, limit is 5');
   if(true)ok(okc===5,'burst must be capped at exactly 5 (got '+okc+')');else ok(okc>5,'old check-then-insert expected to leak (got '+okc+')');}
  // Scheduled poll contract: the public quiz page expects a poll object with numeric IDs and option rows.
  [s,j]=await call('GET','/api/poll');ok(s===200&&j===null,'no active poll returns null');
  const emptyTs=Math.floor(Date.now()/1000),emptyPollId=Number(db.prepare("insert into polls(title,starts_at,ends_at,status) values('Empty poll',?,?,'active')").run(emptyTs-60,emptyTs+3600).lastInsertRowid);
  [s,j]=await call('GET','/api/poll');ok(s===200&&j===null,'active poll without options is not exposed');
  db.prepare('update polls set status=? where id=?').run('closed',emptyPollId);
  const ts=Math.floor(Date.now()/1000),pollId=Number(db.prepare("insert into polls(title,category,starts_at,ends_at,status) values('Test spotlight','Community poll',?,?, 'active')").run(ts-60,ts+3600).lastInsertRowid);
  const optionId=Number(db.prepare("insert into poll_options(poll_id,label,position) values(?,?,0)").run(pollId,'Horror Collector').lastInsertRowid);
  const optionId2=Number(db.prepare("insert into poll_options(poll_id,label,position) values(?,?,1)").run(pollId,'Another series').lastInsertRowid);
  [s,j]=await call('GET','/api/poll');ok(s===200&&j.id===pollId&&j.title==='Test spotlight'&&j.options.length===2&&j.options[0].id===optionId,'active poll response matches frontend contract');
  [s]=await call('POST','/api/poll/vote',{poll_id:'bad',option_id:optionId},{'CF-Connecting-IP':'5.5.5.4'});ok(s===400,'invalid poll identifiers rejected');
  for(let i=0;i<3;i++){[s,j]=await call('POST','/api/poll/vote',{poll_id:pollId,option_id:optionId},{'CF-Connecting-IP':'5.5.5.5'});ok(s===200&&j.id===pollId,'valid vote '+(i+1)+' accepted and updated poll returned')}
  [s]=await call('POST','/api/poll/vote',{poll_id:pollId,option_id:optionId},{'CF-Connecting-IP':'5.5.5.5'});ok(s===429,'4th vote limited');
  [s,j]=await call('GET','/api/poll');ok(j.options.find(x=>x.id===optionId).votes===3,'scheduled poll votes counted');
  [s]=await call('POST','/api/poll/vote',{poll_id:pollId,option_id:999999},{'CF-Connecting-IP':'6.6.6.6'});ok(s===404,'unknown option 404');
  // Invalid option attempts must not consume the per-visitor allowance.
  for(let i=0;i<3;i++){[s,j]=await call('POST','/api/poll/vote',{poll_id:pollId,option_id:999999},{'CF-Connecting-IP':'6.6.6.8'});ok(s===404,'invalid option does not consume vote allowance '+(i+1))}
  [s,j]=await call('POST','/api/poll/vote',{poll_id:pollId,option_id:optionId},{'CF-Connecting-IP':'6.6.6.8'});ok(s===200,'valid vote accepted after invalid option attempts');
  [s]=await call('POST','/api/poll/vote',{poll_id:pollId,option_id:optionId},{'CF-Connecting-IP':'6.6.6.8'});ok(s===200,'second valid vote accepted after invalid option attempts');
  [s]=await call('POST','/api/poll/vote',{poll_id:pollId,option_id:optionId},{'CF-Connecting-IP':'6.6.6.8'});ok(s===200,'third valid vote accepted after invalid option attempts');
  [s]=await call('POST','/api/poll/vote',{poll_id:pollId,option_id:optionId},{'CF-Connecting-IP':'6.6.6.8'});ok(s===429,'fourth valid vote limited after invalid option attempts');
  db.prepare('update polls set ends_at=? where id=?').run(ts-1,pollId);
  [s,j]=await call('GET','/api/poll');ok(s===200&&j===null,'expired poll is not exposed');
  [s]=await call('POST','/api/poll/vote',{poll_id:pollId,option_id:optionId2},{'CF-Connecting-IP':'6.6.6.7'});ok(s===409,'expired poll rejects votes');
  if(true){
    for(let i=0;i<6;i++)await call('POST','/api/articles/'+ID+'/comments',{name:'',text:'x'},{'CF-Connecting-IP':'8.8.8.8'});
    for(let i=0;i<5;i++){[s]=await call('POST','/api/articles/'+ID+'/comments',{name:'v',text:'ok'+i},{'CF-Connecting-IP':'8.8.8.8'});ok(s===200,'invalid requests do not use up the limit '+i)}
    // Requests for nonexistent articles must not consume the comment quota.
    for(let i=0;i<5;i++){[s]=await call('POST','/api/articles/999/comments',{name:'v',text:'missing'},{'CF-Connecting-IP':'5.5.5.5'});ok(s===404,'missing article does not consume comment quota '+i)}
    [s]=await call('POST','/api/articles/'+ID+'/comments',{name:'v',text:'valid after misses'},{'CF-Connecting-IP':'5.5.5.5'});ok(s===200,'valid comment remains available after nonexistent article requests');
    // body limits
    [s]=await call('POST','/api/articles/'+ID+'/comments',null,{'CF-Connecting-IP':'3.3.3.3'},JSON.stringify({name:'a',text:'x'.repeat(5000)}));ok(s===413,'oversize comment 413');
    [s]=await call('POST','/api/articles/'+ID+'/comments',null,{'CF-Connecting-IP':'3.3.3.6'},JSON.stringify({name:'a',text:'😀'.repeat(1100)}));ok(s===413,'multibyte UTF-8 comment is limited by bytes even when JS character count is below the cap');
    [s]=await call('POST','/api/poll/vote',null,{'CF-Connecting-IP':'3.3.3.4'},JSON.stringify({poll_id:pollId,option_id:optionId,extra:'x'.repeat(2000)}));ok(s===413,'oversize vote 413');
    [s]=await call('POST','/api/articles',null,A,JSON.stringify({title:'t',body:'x'.repeat(70000)}));ok(s===413,'oversize article 413');
    [s]=await call('POST','/api/articles/'+ID+'/comments',null,{'CF-Connecting-IP':'3.3.3.5'},'not json');ok(s===400,'bad json 400');
    // admin brute force
    let last=0;for(let i=0;i<12;i++)[last]=await call('DELETE','/api/articles/'+ID,null,{'x-admin-key':'guess'+i,'CF-Connecting-IP':'9.9.9.9'});ok(last===429,'wrong-key guesses get throttled');
    [s]=await call('DELETE','/api/articles/'+ID,null,{...A,'CF-Connecting-IP':'10.9.9.9'});ok(s===200,'right key from another visitor still works');
    // pagination
    [s,j]=await call('POST','/api/articles',{title:'P',body:'pg'},A);const P=j.id;
    for(let i=0;i<35;i++)await call('POST','/api/articles/'+P+'/comments',{name:'u'+i,text:'c'+i},{'CF-Connecting-IP':'11.0.0.'+i});
    [s,j]=await call('GET','/api/articles/'+P+'/comments');ok(j.length===35&&j[0].text==='c34'&&j[0].id,'default returns all 35 newest first with ids');
    [s,j]=await call('GET','/api/articles/'+P+'/comments?limit=10');const p1=j;ok(p1.length===10&&p1[0].text==='c34','limit=10');
    [s,j]=await call('GET','/api/articles/'+P+'/comments?limit=10&before='+p1[9].id);ok(j.length===10&&j[0].id<p1[9].id&&j[0].text==='c24','before= next page without overlap');
    [s,j]=await call('GET','/api/articles/'+P+'/comments?limit=9999');ok(j.length===35,'limit clamps to 200');
    // export + fingerprint
    let ex;[s,ex]=await call('GET','/api/export');ok(s===200&&ex.fp&&ex.articles.length===2&&ex.comments[P].length===30&&ex.articles.find(a=>a.id===P).comments===35&&ex.poll.length===3,'export shape');
    [s,j]=await call('GET','/api/export?fp='+ex.fp);ok(j.unchanged===true,'unchanged fingerprint short-circuits');
    await call('POST','/api/articles/'+P+'/comments',{name:'n',text:'new'},{'CF-Connecting-IP':'12.0.0.1'});[s,j]=await call('GET','/api/export?fp='+ex.fp);ok(!j.unchanged,'new comment changes fingerprint');
    let fp2=j.fp;const ts2=Math.floor(Date.now()/1000),pollId2=Number(db.prepare("insert into polls(title,starts_at,ends_at,status) values('Fingerprint test',?,?,'active')").run(ts2-60,ts2+3600).lastInsertRowid),optionId3=Number(db.prepare("insert into poll_options(poll_id,label) values(?, 'Fingerprint option')").run(pollId2).lastInsertRowid);await call('POST','/api/poll/vote',{poll_id:pollId2,option_id:optionId3},{'CF-Connecting-IP':'12.0.0.2'});[s,j]=await call('GET','/api/export?fp='+fp2);ok(!j.unchanged,'scheduled poll vote changes export fingerprint');
    fp2=j.fp;[s,j]=await call('POST','/api/articles',{title:'Q',body:'q'},A);[s,j]=await call('GET','/api/export?fp='+fp2);ok(!j.unchanged,'new article changes fingerprint');
    fp2=j.fp;await call('DELETE','/api/articles/'+P,null,A);[s,j]=await call('GET','/api/export?fp='+fp2);ok(!j.unchanged,'delete changes fingerprint');
    [s,j]=await call('GET','/api/articles/'+P+'/comments');ok(j.length===0,'delete removed comments');
    // Privacy-first pageview collection: fixed route taxonomy, hostname-only referrer and monthly keyed network identifier.
    {
      const secret='analytics-test-secret-at-least-32-bytes',a=await mk(repo,{ANALYTICS_HASH_SECRET:secret});
      [s,j]=await a.call('POST','/api/analytics/pageview',{route:'article',content_id:42,referrer_host:'www.google.com'},{'CF-Connecting-IP':'198.51.100.42'});
      ok(s===202&&j.ok===true,'valid pageview accepted');
      const row=a.db.prepare('select route,content_id,referrer_host,visitor_hash,created_at from page_views').get();
      const month=new Date().toISOString().slice(0,7);
      const expected=createHmac('sha256',secret).update('198.51.100.42|'+month+'|marimoblog-pageview').digest('hex');
      ok(row.route==='article'&&row.content_id===42&&row.referrer_host==='www.google.com','pageview stores only approved route metadata');
      ok(row.visitor_hash===expected&&row.visitor_hash.length===64&&!row.visitor_hash.includes('198.51.100.42'),'network identifier is a keyed monthly HMAC, not a raw IP or plain hash');
      ok(typeof row.created_at==='number','pageview timestamp is numeric');
      [s]=await a.call('POST','/api/analytics/pageview',{route:'unknown'});ok(s===400,'unknown pageview route rejected');
      [s]=await a.call('POST','/api/analytics/pageview',{route:'article'});ok(s===400,'article pageview requires a content ID');
      [s]=await a.call('POST','/api/analytics/pageview',{route:'home',content_id:42});ok(s===400,'content ID rejected on a non-content route');
      [s]=await a.call('POST','/api/analytics/pageview',{route:'home',referrer_host:'bad host'});ok(s===400,'referrer containing whitespace rejected');
      [s]=await a.call('POST','/api/analytics/pageview',{route:'home',referrer_host:'..evil.example'});ok(s===400,'malformed referrer hostname rejected');
      [s]=await a.call('POST','/api/analytics/pageview',{route:'anime'});ok(s===202,'anime browse page may omit a specific anime ID');
      ok(a.db.prepare('select count(*) n from page_views').get().n===2,'invalid pageview requests do not create records');
    }
    {
      const noSecret=await mk(repo,{ANALYTICS_HASH_SECRET:''});
      [s]=await noSecret.call('POST','/api/analytics/pageview',{route:'home'},{'CF-Connecting-IP':'198.51.100.9'});
      ok(s===503,'analytics fails closed without dedicated secret');
      ok(noSecret.db.prepare('select count(*) n from page_views').get().n===0&&noSecret.db.prepare("select count(*) n from hits where what='pageview'").get().n===0,'missing secret stores no event and consumes no quota');
    }
    {
      const a=await mk(repo,{ANALYTICS_HASH_SECRET:'analytics-test-secret-at-least-32-bytes'}),ip='198.51.100.88';
      const calls=await Promise.all(Array.from({length:32},()=>a.call('POST','/api/analytics/pageview',{route:'home'},{'CF-Connecting-IP':ip})));
      ok(calls.filter(r=>r[0]===202).length===30&&calls.filter(r=>r[0]===429).length===2,'pageview endpoint enforces atomic 30-per-minute network limit');
    }
    // gql proxy
    [s]=await call('POST','/api/gql',null,{},'nope');ok(s===400,'gql bad json');
    [s]=await call('POST','/api/gql',{query:'mutation{x}'});ok(s===400,'gql mutation refused');
    [s]=await call('POST','/api/gql',null,{},JSON.stringify({query:'x'.repeat(21000)}));ok(s===413,'gql too big');
    [s]=await call('POST','/api/gql',null,{},JSON.stringify({query:'😀'.repeat(6000)}));ok(s===413,'gql UTF-8 byte limit rejects multibyte payload');
    let calls=0;const store=new Map();globalThis.caches={default:{async match(k){const v=store.get(k.url);return v?v.clone():undefined},async put(k,v){store.set(k.url,v)}}};
    const rf=globalThis.fetch;globalThis.fetch=async()=>{calls++;return new Response('{"data":{"ok":1}}')};
    const wk=(await import(repo+'worker/worker.js?q')).default;const pend=[];const ctx={waitUntil(p){pend.push(p)}};
    const g=async()=>{const r=await wk.fetch(new Request('https://w/api/gql',{method:'POST',body:JSON.stringify({query:'query{Media{id}}'}),headers:{'CF-Connecting-IP':'13.0.0.1'}}),env,ctx);await Promise.all(pend);return r.status};
    ok(await g()===200&&await g()===200&&calls===1,'gql proxy caches (AniList called '+calls+' time for 2 requests)');globalThis.fetch=rf;
  }
  // CORS
  [s,,h]=await call('OPTIONS','/api/articles');ok(s===204&&h.get('access-control-allow-origin')==='*','CORS default *');
  if(true){
    const e2=await mk(repo,{ALLOWED_ORIGINS:'https://a.example, https://b.example'});
    let r;[s,,r]=await e2.call('GET','/api/poll',null,{Origin:'https://b.example'});ok(r.get('access-control-allow-origin')==='https://b.example'&&r.get('vary')==='Origin','CORS echoes an allowed origin');
    [s,,r]=await e2.call('GET','/api/poll',null,{Origin:'https://evil.example'});ok(r.get('access-control-allow-origin')==='https://a.example','CORS never echoes an unknown origin');
    // error path hides internals
    const e3=await mk(repo);e3.env.DB.prepare=()=>{throw new Error('secret db detail sekret')};
    [s,j]=await e3.call('GET','/api/poll');ok(s===500&&j.detail==='server error'&&!JSON.stringify(j).includes('secret'),'500 hides internals');
  }
  ok(!all.join('').includes('sekret'),'admin key never appears in any response');
  // D1 operations per request (reads+writes counted as queries)
  const m2=await mk(repo);await m2.call('POST','/api/articles',{title:'T',body:'B'},A);const mt=Math.floor(Date.now()/1000),mp=Number(m2.db.prepare("insert into polls(title,starts_at,ends_at,status) values('Metrics',?,?, 'active')").run(mt-60,mt+3600).lastInsertRowid),mo=Number(m2.db.prepare("insert into poll_options(poll_id,label) values(?, 'Option')").run(mp).lastInsertRowid);const cnt=async(f)=>{m2.ops.reads=m2.ops.writes=0;await f();return m2.ops.reads+'r/'+m2.ops.writes+'w'};
  console.log('  D1 queries per request  comment POST:',await cnt(()=>m2.call('POST','/api/articles/1/comments',{name:'a',text:'b'},{'CF-Connecting-IP':'20.0.0.1'})),'| vote POST:',await cnt(()=>m2.call('POST','/api/poll/vote',{poll_id:mp,option_id:mo},{'CF-Connecting-IP':'20.0.0.2'})),'| GET comments:',await cnt(()=>m2.call('GET','/api/articles/1/comments')),'| GET poll:',await cnt(()=>m2.call('GET','/api/poll')));
}
await suite('worker/worker.js',REPO);
console.log('\nworker tests: pass',pass,'fail',fail);process.exit(fail?1:0);
