import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import crypto from 'node:crypto';

const root=new URL('../',import.meta.url).pathname;
const schema=fs.readFileSync(root+'worker/schema.sql','utf8');
const workerMod=await import(new URL('../worker/worker.js',import.meta.url).href+'?test='+Date.now());
const worker=workerMod.default;
const nowS=()=>Math.floor(Date.now()/1000);
function make(extra={},lat=0){
  const db=new DatabaseSync(':memory:');db.exec(schema);
  const ops={reads:0,writes:0};
  const prepare=sql=>{
    const numbered=[...sql.matchAll(/\\?(\\d+)/g)],normalized=numbered.length?sql.replace(/\\?(\\d+)/g,'?'):sql,st=db.prepare(normalized);let args=[];
    const values=()=>numbered.length?numbered.map(m=>args[Number(m[1])-1]):args;
    const wait=()=>lat?new Promise(r=>setTimeout(r,lat)):Promise.resolve();
    const q={bind(...a){args=a;return q},async first(){await wait();ops.reads++;return st.get(...values())??null},async all(){await wait();ops.reads++;return{results:st.all(...values())}},async run(){await wait();ops.writes++;const r=st.run(...values());return{meta:{last_row_id:Number(r.lastInsertRowid),changes:Number(r.changes)}}},_run(){const r=st.run(...values());return{meta:{last_row_id:Number(r.lastInsertRowid),changes:Number(r.changes)}}}};
    return q;
  };
  const env={ADMIN_KEY:'legacy-admin-key',STUDIO_BRIDGE_SECRET:'bridge-test-secret',ANALYTICS_HASH_SECRET:'analytics-test-secret-at-least-32-bytes',DB:{prepare,async batch(list){db.exec('BEGIN');try{const r=list.map(q=>q._run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}},...extra};
  let ip=0;
  const call=async(method,path,body,headers={},raw)=>{
    const payload=raw!==undefined?raw:(body===undefined?undefined:JSON.stringify(body));
    const h={'CF-Connecting-IP':'10.0.0.'+(++ip%240+1),...headers};
    if(payload!==undefined&&!h['Content-Type']&&!h['content-type'])h['Content-Type']='application/json';
    const res=await worker.fetch(new Request('https://worker.example'+path,{method,headers:h,body:payload}),env,{waitUntil(){}});
    const text=await res.text();let data;try{data=JSON.parse(text)}catch{data=text}
    return [res.status,data,res.headers];
  };
  return {db,env,call,ops};
}
const sha=raw=>crypto.createHash('sha256').update(raw).digest('hex');
function signed(raw,nonce=crypto.randomBytes(16).toString('base64url'),timestamp=nowS(),secret='bridge-test-secret'){
  const message=`${timestamp}.${nonce}.POST./api/studio/bridge.${sha(raw)}`;
  const signature=crypto.createHmac('sha256',secret).update(message).digest('hex');
  return {'X-Studio-Timestamp':String(timestamp),'X-Studio-Nonce':nonce,'X-Studio-Signature':signature};
}
async function bridge(ctx,payload,opts={}){
  const raw=JSON.stringify(payload);
  return ctx.call('POST','/api/studio/bridge',undefined,signed(raw,opts.nonce,opts.timestamp??nowS(),opts.secret),raw);
}
const image=n=>`https://images.example/${n}.jpg`;
const pollData=(over={})=>({title:'Community poll',category:'Monthly',starts_at:nowS()-30,ends_at:nowS()+3600,options:[{label:'Option A',image_url:image('a')},{label:'Option B',image_url:image('b')}],...over});

test('fresh schema contains private bridge replay, publication identity, polls and communities',()=>{
  const x=make();
  const names=x.db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x=>x.name);
  for(const n of ['studio_nonces','site_rev','polls','poll_options','community_integrations'])assert.ok(names.includes(n),n+' exists');
  assert.ok(x.db.prepare('PRAGMA table_info(articles)').all().some(x=>x.name==='studio_draft_id'));
  const relationColumns=x.db.prepare('PRAGMA table_info(anime_character_relationships)').all().map(x=>x.name);assert.ok(relationColumns.includes('source_license'));assert.ok(relationColumns.includes('source_credit'));
  assert.deepEqual(x.db.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('existing-D1 migrations preserve legacy data, add required bridge tables and keep repeatable parts repeatable',()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(root+'tests/fixtures/original-schema.sql','utf8'));
  db.exec("UPDATE poll SET votes=10 WHERE rowid=1; UPDATE poll SET votes=5 WHERE rowid=2; UPDATE poll SET votes=3 WHERE rowid=3");
  const features=fs.readFileSync(root+'worker/studio-features-migration.sql','utf8');
  const idem=fs.readFileSync(root+'worker/studio-publication-idempotency-migration.sql','utf8');
  const analytics=fs.readFileSync(root+'worker/page-analytics-migration.sql','utf8');
  db.exec(features);db.exec(features);db.exec(idem);db.exec(analytics);db.exec(analytics);
  const legacy=db.prepare("SELECT label,votes FROM poll_options WHERE poll_id=(SELECT id FROM polls WHERE category='Legacy' ORDER BY id LIMIT 1) ORDER BY votes DESC").all();
  assert.deepEqual(legacy.map(x=>x.votes),[10,5,3],
    'the migration preserves the original poll vote counts in the archived poll');
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x=>x.name);
  for(const name of ['studio_nonces','site_rev','polls','poll_options','poll_votes','community_integrations','page_views'])assert.ok(tables.includes(name),name+' exists');
  assert.ok(db.prepare('PRAGMA table_info(articles)').all().some(x=>x.name==='studio_draft_id'));
  const hitPlan=db.prepare('EXPLAIN QUERY PLAN SELECT count(*) FROM hits WHERE t>?').all(nowS()-3600).map(x=>x.detail).join(' ');
  const cleanupPlan=db.prepare('EXPLAIN QUERY PLAN DELETE FROM hits WHERE t<?').all(nowS()-3600).map(x=>x.detail).join(' ');
  assert.match(hitPlan,/hits_by_time/,'recent-hit analytics should use the timestamp index');
  assert.match(cleanupPlan,/hits_by_time/,'age-based hit cleanup should use the timestamp index');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('source-license migration adds ODbL attribution columns to an existing relationship table',()=>{
  const db=new DatabaseSync(':memory:');
  db.exec("CREATE TABLE anime_character_relationships(id INTEGER PRIMARY KEY,anime_id INTEGER NOT NULL)");
  db.exec(fs.readFileSync(root+'worker/character-relationship-source-license-migration.sql','utf8'));
  const columns=db.prepare('PRAGMA table_info(anime_character_relationships)').all().map(x=>x.name);
  assert.ok(columns.includes('source_license'));
  assert.ok(columns.includes('source_credit'));
});

test('public reads work while direct public article writes remain disabled',async()=>{
  const x=make();let [s,rows]=await x.call('GET','/api/articles');
  assert.equal(s,200);assert.equal(rows.length,1);
  [s]=await x.call('POST','/api/articles',{title:'Direct write',body:'No'} ,{'x-admin-key':'legacy-admin-key'});assert.equal(s,403);
  [s]=await x.call('DELETE','/api/articles/1',undefined,{'x-admin-key':'legacy-admin-key'});assert.equal(s,403);
  x.db.prepare('INSERT INTO comments(article_id,name,text,created) VALUES(?,?,?,?)').run(1,'Reader','First comment',nowS());
  x.db.prepare('INSERT INTO comments(article_id,name,text,created) VALUES(?,?,?,?)').run(1,'Reader','Second comment',nowS());
  const [detailStatus,detail]=await x.call('GET','/api/articles/1');assert.equal(detailStatus,200);assert.equal(detail.comments,2);assert.equal(Object.hasOwn(detail,'studio_draft_id'),false);
});

test('signed bridge rejects unsigned, tampered, replayed, stale and wrong-secret requests',async()=>{
  const x=make(),raw=JSON.stringify({action:'overview'}),h=signed(raw,'abcdefghijklmnopqrstuv');
  let [s,j]=await x.call('POST','/api/studio/bridge',undefined,h,raw);assert.equal(s,200);assert.deepEqual(j,{articles:1,comments:0});
  [s]=await x.call('POST','/api/studio/bridge',{action:'overview'});assert.equal(s,401);
  [s]=await x.call('POST','/api/studio/bridge',undefined,h,JSON.stringify({action:'delete_article',id:1}));assert.equal(s,401);
  [s]=await x.call('POST','/api/studio/bridge',undefined,h,raw);assert.equal(s,401);
  [s]=await bridge(x,{action:'overview'},{timestamp:nowS()-600});assert.equal(s,401);
  [s]=await bridge(x,{action:'overview'},{secret:'wrong-secret'});assert.equal(s,401);
  const y=make({STUDIO_BRIDGE_SECRET:undefined});[s]=await bridge(y,{action:'overview'});assert.equal(s,401);
});

test('Studio publication is idempotent across retries even when the first response is lost',async()=>{
  const x=make(),draft='d4e7c5a1-6b3f-4f2a-9c8d-123456789abc';
  let [s,j]=await bridge(x,{action:'upsert_article',draft_id:draft,kind:'News',title:'First attempt',body:'Original body.'});assert.equal(s,201);const id=j.id;
  [s,j]=await bridge(x,{action:'upsert_article',draft_id:draft,kind:'News',title:'Retry attempt',body:'Updated body.'});assert.equal(s,200);assert.equal(j.id,id);
  assert.equal(x.db.prepare('SELECT count(*) n FROM articles').get().n,2);
  assert.equal(x.db.prepare('SELECT count(*) n FROM articles WHERE studio_draft_id=?').get(draft).n,1);
  const [,article]=await x.call('GET','/api/articles/'+id);assert.equal(article.title,'Retry attempt');assert.equal(article.body,'Updated body.');
});

test('Studio can revise an existing public article without allowing another draft to claim it',async()=>{
  const x=make(),draft='a4e7c5a1-6b3f-4f2a-9c8d-123456789abc';
  let [s,j]=await bridge(x,{action:'upsert_article',draft_id:draft,id:1,kind:'Analysis',title:'Revised existing',body:'Revised body.'});assert.equal(s,200);assert.equal(j.id,1);
  [s,j]=await bridge(x,{action:'upsert_article',draft_id:'b4e7c5a1-6b3f-4f2a-9c8d-123456789abc',id:1,kind:'News',title:'Collision',body:'No'});assert.equal(s,409);
});

test('concurrent Studio retries converge on one public article',async()=>{
  const x=make({},1),draft='c4e7c5a1-6b3f-4f2a-9c8d-123456789abc';
  const results=await Promise.all(Array.from({length:8},(_,i)=>bridge(x,{action:'upsert_article',draft_id:draft,kind:'News',title:'Retry '+i,body:'Same draft key.'})));
  assert.ok(results.every(r=>r[0]===200||r[0]===201));
  assert.equal(new Set(results.map(r=>r[1].id)).size,1);
  assert.equal(x.db.prepare('SELECT count(*) n FROM articles').get().n,2);
});

test('Studio list, detail, overview, analytics and delete actions match dashboard response shapes',async()=>{
  const x=make();let [s,j]=await bridge(x,{action:'list_articles'});assert.equal(s,200);assert.ok(Array.isArray(j.articles));
  [s,j]=await bridge(x,{action:'get_article',id:1});assert.equal(s,200);assert.equal(j.title,'Welcome to marimoblog');
  [s,j]=await bridge(x,{action:'overview'});assert.deepEqual(j,{articles:1,comments:0});
  [s,j]=await bridge(x,{action:'analytics'});assert.equal(s,200);assert.equal(j.articles,1);
  await x.call('POST','/api/articles/1/comments',{name:'Reader',text:'A comment'});
  [s,j]=await bridge(x,{action:'list_comments'});assert.equal(s,200);assert.equal(j.comments.length,1);
  [s,j]=await bridge(x,{action:'delete_comment',id:j.comments[0].id});assert.equal(s,200);
  [s,j]=await bridge(x,{action:'delete_article',id:1});assert.equal(s,200);
  assert.equal((await x.call('GET','/api/articles/1'))[0],404);
});

test('poll management supports scheduled creation, active voting, history and overlap protection',async()=>{
  const x=make();let [s,j]=await bridge(x,{action:'create_poll',...pollData({starts_at:nowS()+30,ends_at:nowS()+3600})});assert.equal(s,201);const id=j.id;
  [s,j]=await x.call('GET','/api/poll');assert.equal(s,200);assert.equal(j,null);
  [s,j]=await bridge(x,{action:'create_poll',...pollData({starts_at:nowS()+40,ends_at:nowS()+4000})});assert.equal(s,409);
  [s,j]=await bridge(x,{action:'list_polls'});assert.equal(s,200);assert.ok(j.some(p=>p.id===id));
  const x2=make();
  [s,j]=await bridge(x2,{action:'create_poll',...pollData()});assert.equal(s,201);
  [s,j]=await x2.call('GET','/api/poll');assert.equal(s,200);assert.equal(j.status,'active');const option=j.options[0].id;
  [s,j]=await x2.call('POST','/api/poll/vote',{poll_id:j.id,option_id:option});assert.equal(s,200);assert.equal(j.options[0].votes,1);
  [s,j]=await bridge(x2,{action:'close_poll',id:j.id});assert.equal(s,200);
  [s,j]=await x2.call('GET','/api/polls/history');assert.equal(s,200);assert.ok(j.some(p=>p.id===1));
});

test('poll history and Studio poll listing load options in one bounded batch query',async()=>{
  const x=make();
  const now=nowS();
  const a=x.db.prepare("INSERT INTO polls(title,category,starts_at,ends_at,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").run('Current A','Monthly',now-20,now+3600,'active',now,now).lastInsertRowid;
  const b=x.db.prepare("INSERT INTO polls(title,category,starts_at,ends_at,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").run('Current B','Monthly',now-10,now+3600,'active',now,now).lastInsertRowid;
  for(const id of [a,b])for(const label of ['Nominee 1','Nominee 2'])x.db.prepare('INSERT INTO poll_options(poll_id,label,image_url,votes) VALUES(?,?,?,?)').run(id,label,image(label),3);
  let before=x.ops.reads;let [s,j]=await bridge(x,{action:'list_polls'});assert.equal(s,200);assert.ok(x.ops.reads-before<=3,'poll listing must use a fixed, bounded number of reads');
  assert.ok(j.length>=2);assert.equal(j.find(p=>p.id===a).options.length,2);assert.equal(j.find(p=>p.id===b).options[0].votes,3);
  x.db.prepare("UPDATE polls SET status='closed',ends_at=? WHERE id IN (?,?)").run(now-1,a,b);
  before=x.ops.reads;[s,j]=await x.call('GET','/api/polls/history');assert.equal(s,200);assert.ok(x.ops.reads-before<=2,'poll history must use one poll read and one batched options read');
  assert.ok(j.length>=2);assert.equal(j.find(p=>p.id===a).options.length,2);assert.equal(j.find(p=>p.id===b).options.length,2);
});

test('community integrations validate HTTPS/platform and appear in the public directory',async()=>{
  const x=make();let [s,j]=await bridge(x,{action:'save_community',platform:'discord',title:'Official community',description:'Join the discussion',join_url:'https://discord.gg/example',embed_url:'https://discord.com/widget?id=123',section:'community',sort_order:10,is_featured:true,is_active:true});
  assert.equal(s,201);const id=j.id;
  [s,j]=await x.call('GET','/api/community/integrations');assert.equal(s,200);assert.ok(j.some(c=>c.id===id));
  [s]=await bridge(x,{action:'save_community',platform:'discord',title:'Bad URL',join_url:'javascript:alert(1)'});assert.equal(s,400);
  [s]=await bridge(x,{action:'save_community',platform:'discord',title:'Wrong embed host',join_url:'https://discord.gg/example',embed_url:'https://evil.example/embed'});assert.equal(s,400);
  [s,j]=await bridge(x,{action:'delete_community',id});assert.equal(s,200);
});

test('static export preserves the first 30 comments for every exported article',async()=>{
  const x=make(),ids=[];
  for(let i=0;i<60;i++){
    const r=x.db.prepare('INSERT INTO articles(kind,title,body,anime_id,created) VALUES(?,?,?,?,?)').run('News','Article '+i,'Body '+i,null,nowS()+i);
    const articleId=Number(r.lastInsertRowid);ids.push(articleId);
    for(let j=0;j<30;j++)x.db.prepare('INSERT INTO comments(article_id,name,text,created) VALUES(?,?,?,?)').run(articleId,'Reader '+j,'Comment '+j,nowS()+j);
  }
  const [status,data]=await x.call('GET','/api/export');
  assert.equal(status,200);
  assert.equal(data.articles.length,60);
  assert.equal(Object.keys(data.comments).length,60);
  for(const id of ids){
    const page=data.comments[String(id)];
    assert.equal(page.length,30,'each exported article receives a complete first page');
    assert.ok(page.every(c=>Number.isInteger(c.id)),'static comments include cursor IDs');
    assert.ok(page.every((c,i)=>i===0||page[i-1].id>c.id),'comments are newest-first within each article');
  }
  assert.equal(Object.values(data.comments).reduce((n,page)=>n+page.length,0),1800);
});

test('export fingerprint changes after Studio article edits and comment deletion',async()=>{
  const x=make();let [s,first]=await x.call('GET','/api/export');assert.equal(s,200);const fp=first.fp;
  await bridge(x,{action:'upsert_article',draft_id:'e4e7c5a1-6b3f-4f2a-9c8d-123456789abc',kind:'News',title:'Added from Studio',body:'Body.'});
  [s,first]=await x.call('GET','/api/export?fp='+encodeURIComponent(fp));assert.equal(s,200);assert.notEqual(first.unchanged,true);
  const [,articleList]=await bridge(x,{action:'list_articles'});
  const article=articleList.articles.find(a=>a.title==='Added from Studio');
  await x.call('POST','/api/articles/'+article.id+'/comments',{name:'A',text:'Comment'});
  const [,afterComment]=await x.call('GET','/api/export');const fp2=afterComment.fp;
  await bridge(x,{action:'delete_comment',id:1});
  [s,first]=await x.call('GET','/api/export?fp='+encodeURIComponent(fp2));assert.equal(s,200);assert.notEqual(first.unchanged,true);
});


test('export fingerprint changes when a scheduled poll starts and ends',async()=>{
  const x=make(),before=nowS(),starts=before+10,ends=before+3700;
  const poll=x.db.prepare("INSERT INTO polls(title,category,starts_at,ends_at,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)")
    .run('Scheduled launch','Monthly',starts,ends,'scheduled',before,before);
  const id=Number(poll.lastInsertRowid);
  x.db.prepare('INSERT INTO poll_options(poll_id,label,image_url,votes) VALUES(?,?,?,0),(?,?,?,0)')
    .run(id,'Option A',image('a'),id,'Option B',image('b'));
  const originalNow=Date.now;
  try{
    Date.now=()=>before*1000;
    let [s,first]=await x.call('GET','/api/export');assert.equal(s,200);assert.equal(first.poll,null);
    Date.now=()=>(starts+1)*1000;
    [s,first]=await x.call('GET','/api/export?fp='+encodeURIComponent(first.fp));
    assert.equal(s,200);assert.notEqual(first.unchanged,true);assert.equal(first.poll.id,id);
    const activeFp=first.fp;
    Date.now=()=>(ends+1)*1000;
    [s,first]=await x.call('GET','/api/export?fp='+encodeURIComponent(activeFp));
    assert.equal(s,200);assert.notEqual(first.unchanged,true);assert.equal(first.poll,null);
  }finally{Date.now=originalNow;}
});

test('rate limits comments and keeps CORS restricted to configured origins',async()=>{
  const x=make({ALLOWED_ORIGINS:'https://site.example'});
  let s,h;
  [s,,h]=await x.call('OPTIONS','/api/articles');assert.equal(s,204);assert.equal(h.get('access-control-allow-origin'),'https://site.example');
  const ip='203.0.113.5';
  const calls=await Promise.all(Array.from({length:10},(_,i)=>x.call('POST','/api/articles/1/comments',{name:'Reader',text:'Comment '+i},{'CF-Connecting-IP':ip})));
  assert.equal(calls.filter(r=>r[0]===200).length,5);
  assert.equal(calls.filter(r=>r[0]===429).length,5);
});

test('missing article comments do not consume the visitor comment quota',async()=>{
  const x=make(),ip='203.0.113.44';
  for(let i=0;i<5;i++){
    const [status]=await x.call('POST','/api/articles/999999/comments',{name:'Reader',text:'No such article'},{'CF-Connecting-IP':ip});
    assert.equal(status,404);
  }
  const [status]=await x.call('POST','/api/articles/1/comments',{name:'Reader',text:'Valid article comment'},{'CF-Connecting-IP':ip});
  assert.equal(status,200,'a valid comment still has its full quota after nonexistent targets');
});

test('invalid poll votes do not consume the visitor vote quota',async()=>{
  const x=make(),ip='203.0.113.45',now=nowS();
  const pollId=Number(x.db.prepare("INSERT INTO polls(title,category,starts_at,ends_at,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)").run('Quota test','Test',now-30,now+3600,'active',now,now).lastInsertRowid);
  const optionId=Number(x.db.prepare("INSERT INTO poll_options(poll_id,label,image_url,votes) VALUES(?,?,?,0)").run(pollId,'Valid option',image('valid')).lastInsertRowid);
  let status;
  [status]=await x.call('POST','/api/poll/vote',{poll_id:0,option_id:optionId},{'CF-Connecting-IP':ip});
  assert.equal(status,400,'invalid IDs are rejected before quota consumption');
  [status]=await x.call('POST','/api/poll/vote',{poll_id:pollId,option_id:999999},{'CF-Connecting-IP':ip});
  assert.equal(status,404,'an option belonging to another/nonexistent poll is rejected before quota consumption');
  for(let i=0;i<3;i++){
    [status]=await x.call('POST','/api/poll/vote',{poll_id:pollId,option_id:optionId},{'CF-Connecting-IP':ip});
    assert.equal(status,200,'valid vote '+(i+1)+' uses the available quota');
  }
  [status]=await x.call('POST','/api/poll/vote',{poll_id:pollId,option_id:optionId},{'CF-Connecting-IP':ip});
  assert.equal(status,429,'only accepted vote attempts consume the visitor quota');
});

test('JSON request limits count UTF-8 bytes and pageview metadata is strictly validated',async()=>{
  const x=make();
  let [status]=await x.call('POST','/api/analytics/pageview',undefined,{},JSON.stringify({route:'home',extra:'界'.repeat(200)}));
  assert.equal(status,413,'multibyte request bodies cannot bypass the 512-byte cap');
  [status]=await x.call('POST','/api/analytics/pageview',{route:'home',content_id:42});
  assert.equal(status,400,'content IDs are rejected on routes that do not accept them');
  [status]=await x.call('POST','/api/analytics/pageview',{route:'home',referrer_host:'..evil.example'});
  assert.equal(status,400,'referrer host labels must be valid DNS labels');
  [status]=await x.call('POST','/api/analytics/pageview',{route:'home',referrer_host:'-evil.example'});
  assert.equal(status,400,'referrer host labels cannot start with a hyphen');
});

test('old bridge requests without a configured secret fail closed',async()=>{
  const x=make({STUDIO_BRIDGE_SECRET:''});const [s]=await bridge(x,{action:'overview'});assert.equal(s,401);
});


test('pageview endpoint validates route data and stores only a monthly network hash',async()=>{
  const x=make();
  let [s,d]=await x.call('POST','/api/analytics/pageview',{route:'article',content_id:42,referrer_host:'www.google.com'},{'CF-Connecting-IP':'198.51.100.42'});
  assert.equal(s,202);assert.equal(d.ok,true);
  const row=x.db.prepare('SELECT route,content_id,referrer_host,visitor_hash,created_at FROM page_views').get();
  assert.equal(row.route,'article');assert.equal(row.content_id,42);assert.equal(row.referrer_host,'www.google.com');
  assert.equal(row.visitor_hash.length,64);assert.notEqual(row.visitor_hash,'198.51.100.42');
  const month=new Date().toISOString().slice(0,7);
  const expected=crypto.createHmac('sha256','analytics-test-secret-at-least-32-bytes').update('198.51.100.42|'+month+'|marimoblog-pageview').digest('hex');
  assert.equal(row.visitor_hash,expected,'network identifier must be a keyed HMAC, not a publicly reversible plain hash');
  assert.equal(typeof row.created_at,'number');
  [s]=await x.call('POST','/api/analytics/pageview',{route:'unknown'});
  assert.equal(s,400);
  [s]=await x.call('POST','/api/analytics/pageview',{route:'article'});
  assert.equal(s,400);
  [s]=await x.call('POST','/api/analytics/pageview',{route:'home',referrer_host:'bad host'});
  assert.equal(s,400);
  [s]=await x.call('POST','/api/analytics/pageview',{route:'anime'});
  assert.equal(s,202,'anime browse route may omit a specific anime ID');
  assert.equal(x.db.prepare('SELECT count(*) n FROM page_views').get().n,2);
});

test('pageview analytics fails closed without a dedicated secret',async()=>{
  const x=make({ANALYTICS_HASH_SECRET:''});
  const [s]=await x.call('POST','/api/analytics/pageview',{route:'home'},{'CF-Connecting-IP':'198.51.100.9'});
  assert.equal(s,503);
  assert.equal(x.db.prepare('SELECT count(*) n FROM page_views').get().n,0);
  assert.equal(x.db.prepare('SELECT count(*) n FROM hits WHERE what=\'pageview\'').get().n,0);
});

test('pageview endpoint rate-limits repeated requests from one network',async()=>{
  const x=make(),ip='198.51.100.88';
  const calls=await Promise.all(Array.from({length:32},()=>x.call('POST','/api/analytics/pageview',{route:'home'},{'CF-Connecting-IP':ip})));
  assert.equal(calls.filter(r=>r[0]===202).length,30);
  assert.equal(calls.filter(r=>r[0]===429).length,2);
});

test('Studio analytics reports pageviews, distinct network hashes and ranked pages/referrers',async()=>{
  const x=make();
  await x.call('POST','/api/analytics/pageview',{route:'home',referrer_host:'google.com'},{'CF-Connecting-IP':'198.51.100.1'});
  await x.call('POST','/api/analytics/pageview',{route:'article',content_id:12,referrer_host:'google.com'},{'CF-Connecting-IP':'198.51.100.2'});
  await x.call('POST','/api/analytics/pageview',{route:'article',content_id:12,referrer_host:'reddit.com'},{'CF-Connecting-IP':'198.51.100.2'});
  const [status,data]=await bridge(x,{action:'analytics'});
  assert.equal(status,200);
  assert.equal(data.page_views_24h,3);
  assert.equal(data.page_views_7d,3);
  assert.equal(data.page_views_30d,3);
  assert.equal(data.distinct_network_hashes_30d,2);
  assert.equal(data.top_pages[0].route,'article');
  assert.equal(data.top_pages[0].content_id,12);
  assert.equal(data.top_pages[0].views,2);
  assert.equal(data.top_referrers[0].referrer_host,'google.com');
  assert.equal(data.top_referrers[0].views,2);
});


// Regression coverage carried from PR #24 onto the analytics-integrated bridge.
test('concurrent requests cannot bind one Studio draft to two existing public articles',async()=>{
  const x=make({},1),draft='b4e7c5a1-6b3f-4f2a-9c8d-123456789abc';
  x.db.prepare("INSERT INTO articles(kind,title,body,anime_id,created) VALUES(?,?,?,?,?)").run('News','Second article','Second body',null,nowS());
  const results=await Promise.all([
    bridge(x,{action:'upsert_article',draft_id:draft,id:1,kind:'News',title:'Winner A',body:'Body A'}),
    bridge(x,{action:'upsert_article',draft_id:draft,id:2,kind:'News',title:'Winner B',body:'Body B'})
  ]);
  assert.equal(results.filter(r=>r[0]===200).length,1);
  assert.equal(results.filter(r=>r[0]===409).length,1);
  assert.equal(x.db.prepare('SELECT count(*) n FROM articles WHERE studio_draft_id=?').get(draft).n,1);
});

test('bridge does not report success when an unrelated article update fails',async()=>{
  const x=make(),draft='e4e7c5a1-6b3f-4f2a-9c8d-123456789abc';
  const original=x.env.DB.prepare;
  x.env.DB.prepare=(sql)=>{
    const query=original(sql);
    if(sql.startsWith('UPDATE articles SET kind=')){
      return {bind(...args){
        const bound=query.bind(...args);
        return {run:async()=>{throw new Error('D1_ERROR: transient write failure');}};
      }};
    }
    return query;
  };
  const [status]=await bridge(x,{action:'upsert_article',draft_id:draft,id:1,kind:'News',title:'Should not be reported saved',body:'Write must fail.'});
  assert.equal(status,500);
  assert.equal(x.db.prepare('SELECT studio_draft_id FROM articles WHERE id=1').get().studio_draft_id,null);
});


async function withQuizAuth(user,fn){
  const original=globalThis.fetch;
  globalThis.fetch=async(input,init={})=>{
    assert.equal(String(input),'https://lelnrcrupapkznrqbxqe.supabase.co/auth/v1/user');
    assert.equal(init.headers?.Authorization,'Bearer test-quiz-token');
    return new Response(JSON.stringify(user),{status:200,headers:{'Content-Type':'application/json'}});
  };
  try{return await fn()}finally{globalThis.fetch=original}
}
const quizUser={id:'quiz-user-123',user_metadata:{display_name:'Anime Fan',avatar_character_name:'Monkey D. Luffy',avatar_character_url:'https://cdn.myanimelist.net/images/characters/1/1.jpg'}};
const quizAuth={'Authorization':'Bearer test-quiz-token'};

test('quiz migration seeds a varied bank and creates private scoring tables',()=>{
  const x=make();
  const count=x.db.prepare('SELECT count(*) n FROM quiz_questions WHERE is_published=1').get().n;
  assert.ok(count>=25);
  for(const table of ['quiz_profiles','quiz_daily_sessions','quiz_answers'])assert.ok(x.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table));
  const categories=x.db.prepare('SELECT count(DISTINCT category) n FROM quiz_questions WHERE is_published=1').get().n;
  assert.ok(categories>=8);
});

test('guest practice returns five randomized questions and reveals answers only for unranked practice',async()=>{
  const x=make();
  const [status,data]=await x.call('GET','/api/quiz/practice');
  assert.equal(status,200);
  assert.equal(data.mode,'practice');
  assert.equal(data.questions.length,5);
  assert.equal(new Set(data.questions.map(q=>q.id)).size,5);
  for(const q of data.questions){assert.equal(q.options.length,4);assert.ok(q.answer_index>=0&&q.answer_index<4);assert.ok(q.explanation)}
});

test('daily ranked quiz requires a valid Supabase account session',async()=>{
  const x=make();
  const [status]=await x.call('GET','/api/quiz/daily');
  assert.equal(status,401);
});

test('daily five uses a stable shuffled session, scores answers once, tracks streak and keeps leaderboard opt-in',async()=>{
  const x=make();
  await withQuizAuth(quizUser,async()=>{
    const [status,daily]=await x.call('GET','/api/quiz/daily',undefined,quizAuth);
    assert.equal(status,200);
    assert.equal(daily.questions.length,5);
    assert.equal(daily.answered_count,0);
    assert.ok(daily.session_id);
    assert.ok(daily.questions.every(q=>!Object.hasOwn(q,'answer_index')));
    const [againStatus,again]=await x.call('GET','/api/quiz/daily',undefined,quizAuth);
    assert.equal(againStatus,200);
    assert.equal(again.session_id,daily.session_id);
    const session=x.db.prepare('SELECT * FROM quiz_daily_sessions WHERE session_id=?').get(daily.session_id);
    const ids=JSON.parse(session.question_ids),orders=JSON.parse(session.option_orders_json);
    let final;
    for(let i=0;i<ids.length;i++){
      const question=x.db.prepare('SELECT answer_index FROM quiz_questions WHERE id=?').get(ids[i]);
      const correctDisplay=orders[i].indexOf(question.answer_index);
      const [answerStatus,result]=await x.call('POST','/api/quiz/daily/answer',{session_id:daily.session_id,question_id:ids[i],choice_index:correctDisplay},quizAuth);
      assert.equal(answerStatus,200);
      assert.equal(result.correct,true);
      final=result;
    }
    assert.equal(final.completed,true);
    assert.equal(final.correct_count,5);
    assert.equal(final.points,650);
    assert.equal(final.streak,1);
    assert.equal(x.db.prepare('SELECT count(*) n FROM quiz_answers WHERE session_id=?').get(daily.session_id).n,5);
    assert.equal(x.db.prepare('SELECT total_points FROM quiz_profiles WHERE user_id=?').get(quizUser.id).total_points,650);
    const [privateStatus,privateBoard]=await x.call('GET','/api/quiz/leaderboard?period=all');
    assert.equal(privateStatus,200);
    assert.equal(privateBoard.length,0);
    const [optStatus,opt]=await x.call('POST','/api/quiz/leaderboard/opt-in',{opt_in:true},quizAuth);
    assert.equal(optStatus,200);
    assert.equal(opt.leaderboard_opt_in,true);
    const [boardStatus,board]=await x.call('GET','/api/quiz/leaderboard?period=all');
    assert.equal(boardStatus,200);
    assert.equal(board.length,1);
    assert.equal(board[0].display_name,'Anime Fan');
    assert.equal(board[0].avatar_character_name,'Monkey D. Luffy');
    assert.equal(board[0].points,650);
    const [completedStatus,completed]=await x.call('GET','/api/quiz/daily',undefined,quizAuth);
    assert.equal(completedStatus,200);
    assert.equal(completed.completed,true);
    assert.equal(completed.answered_count,5);
    assert.ok(completed.questions.every(q=>Number.isInteger(q.answer_index)));
  });
});

test('daily answer order and duplicate protection prevent skipping or replaying questions',async()=>{
  const x=make();
  await withQuizAuth(quizUser,async()=>{
    const [,daily]=await x.call('GET','/api/quiz/daily',undefined,quizAuth);
    const first=daily.questions[0];
    const [skipStatus]=await x.call('POST','/api/quiz/daily/answer',{session_id:daily.session_id,question_id:daily.questions[1].id,choice_index:0},quizAuth);
    assert.equal(skipStatus,409);
    const [answerStatus]=await x.call('POST','/api/quiz/daily/answer',{session_id:daily.session_id,question_id:first.id,choice_index:0},quizAuth);
    assert.equal(answerStatus,200);
    const [duplicateStatus]=await x.call('POST','/api/quiz/daily/answer',{session_id:daily.session_id,question_id:first.id,choice_index:0},quizAuth);
    assert.equal(duplicateStatus,409);
    const row=x.db.prepare('SELECT answered_count FROM quiz_daily_sessions WHERE session_id=?').get(daily.session_id);
    assert.equal(row.answered_count,1);
  });
});

test('leaderboard only returns opted-in pseudonymous profiles and supports weekly totals',async()=>{
  const x=make();
  await withQuizAuth(quizUser,async()=>{
    await x.call('GET','/api/quiz/daily',undefined,quizAuth);
    await x.call('POST','/api/quiz/leaderboard/opt-in',{opt_in:true},quizAuth);
    const [status,rows]=await x.call('GET','/api/quiz/leaderboard?period=week');
    assert.equal(status,200);
    assert.equal(rows.length,0);
    assert.ok(!JSON.stringify(rows).includes(quizUser.id));
  });
});


test('unfinished daily sessions expire at the IST day boundary and cannot extend a streak late',async()=>{
  const x=make();
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const current=Object.fromEntries(parts.map(p=>[p.type,p.value]));
  const today=current.year+'-'+current.month+'-'+current.day;
  const yesterdayDate=new Date(today+'T00:00:00+05:30');yesterdayDate.setUTCDate(yesterdayDate.getUTCDate()-1);
  const yesterday=yesterdayDate.toISOString().slice(0,10);
  const ids=[1,2,3,4,5],orders=ids.map(()=>[0,1,2,3]),sessionId='00000000-0000-4000-8000-000000000001';
  x.db.prepare('INSERT INTO quiz_profiles(user_id,display_name,updated_at) VALUES(?,?,?)').run(quizUser.id,'Anime Fan',nowS());
  x.db.prepare('INSERT INTO quiz_daily_sessions(session_id,user_id,day_key,question_ids,option_orders_json,started_at) VALUES(?,?,?,?,?,?)')
    .run(sessionId,quizUser.id,yesterday,JSON.stringify(ids),JSON.stringify(orders),nowS()-86400);
  await withQuizAuth(quizUser,async()=>{
    const [status,data]=await x.call('POST','/api/quiz/daily/answer',{session_id:sessionId,question_id:1,choice_index:0},quizAuth);
    assert.equal(status,410);
    assert.match(data.detail,/expired/);
    assert.equal(x.db.prepare('SELECT answered_count FROM quiz_daily_sessions WHERE session_id=?').get(sessionId).answered_count,0);
  });
});


test('missed IST days break the displayed active streak without erasing the best streak',async()=>{
  const x=make();
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const v=Object.fromEntries(parts.map(p=>[p.type,p.value])),today=v.year+'-'+v.month+'-'+v.day;
  const twoDaysAgo=new Date(today+'T00:00:00+05:30');twoDaysAgo.setUTCDate(twoDaysAgo.getUTCDate()-2);
  const last=twoDaysAgo.toISOString().slice(0,10);
  x.db.prepare('INSERT INTO quiz_profiles(user_id,display_name,total_points,current_streak,longest_streak,last_played_day,leaderboard_opt_in,updated_at) VALUES(?,?,?,?,?,?,1,?)')
    .run(quizUser.id,'Anime Fan',1200,6,9,last,nowS());
  await withQuizAuth(quizUser,async()=>{
    const [dailyStatus,daily]=await x.call('GET','/api/quiz/daily',undefined,quizAuth);
    assert.equal(dailyStatus,200);
    assert.equal(daily.profile.current_streak,0);
    assert.equal(daily.profile.longest_streak,9);
    const [boardStatus,board]=await x.call('GET','/api/quiz/leaderboard?period=all');
    assert.equal(boardStatus,200);
    assert.equal(board[0].current_streak,0);
  });
});


test('practice mode filters by anime category and difficulty while preserving random five-question rounds',async()=>{
  const x=make();
  const insert=x.db.prepare('INSERT INTO quiz_questions(prompt,options_json,answer_index,explanation,category,difficulty,is_published,created_at,updated_at) VALUES(?,?,?,?,?,?,1,?,?)');
  for(let i=0;i<5;i++)insert.run('Filter test question number '+i,JSON.stringify(['Correct '+i,'Wrong A','Wrong B','Wrong C']),0,'A test explanation.','Filter Test Anime','hard',nowS(),nowS());
  for(let i=0;i<4;i++)insert.run('Small category question number '+i,JSON.stringify(['Correct '+i,'Wrong A','Wrong B','Wrong C']),0,'A test explanation.','Small Test Anime','easy',nowS(),nowS());
  const [categoryStatus,categories]=await x.call('GET','/api/quiz/categories');
  assert.equal(categoryStatus,200);
  assert.ok(categories.some(c=>c.category==='Filter Test Anime'&&c.questions===5));
  const [filteredStatus,filtered]=await x.call('GET','/api/quiz/practice?category=Filter%20Test%20Anime&difficulty=hard');
  assert.equal(filteredStatus,200);
  assert.equal(filtered.questions.length,5);
  assert.ok(filtered.questions.every(q=>q.category==='Filter Test Anime'&&q.difficulty==='hard'));
  const [tooSmallStatus,tooSmall]=await x.call('GET','/api/quiz/practice?category=Small%20Test%20Anime');
  assert.equal(tooSmallStatus,422);
  assert.match(tooSmall.detail,/at least five/);
  const [invalidStatus]=await x.call('GET','/api/quiz/practice?difficulty=nightmare');
  assert.equal(invalidStatus,400);
});


test('account library sync is private, validated, bounded and supports per-account removal',async()=>{
  const x=make();
  const items=[
    {url:'https://marimoblog.example/articles/42/',title:'A saved article',provider:'article',savedAt:'2026-12-27T12:00:00.000Z'},
    {url:'https://www.youtube.com/playlist?list=abc',title:'Anime playlist',provider:'youtube',savedAt:'2026-12-27T13:00:00.000Z'}
  ];
  let [status,data]=await x.call('GET','/api/library');assert.equal(status,401);
  [status,data]=await x.call('POST','/api/library',{items},quizAuth);assert.equal(status,401);
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('POST','/api/library',{items},quizAuth);
    assert.equal(status,200);assert.equal(data.upserted,2);
    [status,data]=await x.call('GET','/api/library',undefined,quizAuth);
    assert.equal(status,200);assert.equal(data.length,2);
    assert.equal(data[0].url,items[1].url);assert.equal(data[0].savedAt,items[1].savedAt);
    assert.equal(Object.hasOwn(data[0],'user_id'),false);
    [status,data]=await x.call('POST','/api/library',{items:[{...items[0],title:'Updated title',savedAt:'2026-12-28T12:00:00.000Z'}]},quizAuth);
    assert.equal(status,200);
    assert.equal(x.db.prepare('SELECT count(*) n FROM reader_library_items WHERE user_id=?').get(quizUser.id).n,2);
    assert.equal(x.db.prepare('SELECT title FROM reader_library_items WHERE user_id=? AND url=?').get(quizUser.id,items[0].url).title,'Updated title');
  });
  const other={id:'different-reader',user_metadata:{display_name:'Other reader'}};
  await withQuizAuth(other,async()=>{
    [status,data]=await x.call('GET','/api/library',undefined,quizAuth);
    assert.equal(status,200);assert.deepEqual(data,[]);
    [status,data]=await x.call('DELETE','/api/library?url='+encodeURIComponent(items[0].url),undefined,quizAuth);
    assert.equal(status,200);assert.equal(data.removed,0);
  });
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('DELETE','/api/library?url='+encodeURIComponent(items[0].url),undefined,quizAuth);
    assert.equal(status,200);assert.equal(data.removed,1);
    [status,data]=await x.call('GET','/api/library',undefined,quizAuth);
    assert.equal(data.length,1);assert.equal(data[0].url,items[1].url);
  });
});

test('account library rejects unsafe URLs, unsupported providers, invalid dates, duplicates and oversized batches',async()=>{
  const x=make();
  const bad=[
    {url:'http://example.com/a',title:'HTTP',provider:'external'},
    {url:'https://user:pass@example.com/a',title:'Credentials',provider:'external'},
    {url:'https://example.com/a',title:'Unsupported',provider:'torrent'},
    {url:'https://example.com/a',title:'Invalid date',provider:'external',savedAt:'not-a-date'}
  ];
  await withQuizAuth(quizUser,async()=>{
    for(const item of bad){const [status]=await x.call('POST','/api/library',{items:[item]},quizAuth);assert.equal(status,400)}
    const duplicate={url:'https://example.com/same',title:'Same',provider:'external'};
    const [duplicateStatus]=await x.call('POST','/api/library',{items:[duplicate,duplicate]},quizAuth);assert.equal(duplicateStatus,400);
    const [largeStatus]=await x.call('POST','/api/library',{items:Array.from({length:51},(_,i)=>({url:'https://example.com/'+i,title:'Item '+i,provider:'external'}))},quizAuth);assert.equal(largeStatus,400);
    const [badDelete]=await x.call('DELETE','/api/library',undefined,quizAuth);assert.equal(badDelete,400);
  });
});

test('reader library migration is additive and repeatable',()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(root+'tests/fixtures/original-schema.sql','utf8'));
  const migration=fs.readFileSync(root+'worker/reader-library-migration.sql','utf8');
  db.exec(migration);db.exec(migration);
  const cols=db.prepare('PRAGMA table_info(reader_library_items)').all().map(x=>x.name);
  assert.deepEqual(cols,['user_id','url','title','provider','saved_at','updated_at']);
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});


test('account library enforces a 500-item per-user cap without blocking updates',async()=>{
  const x=make();
  for(let i=0;i<500;i++)x.db.prepare('INSERT INTO reader_library_items(user_id,url,title,provider,saved_at,updated_at) VALUES(?,?,?,?,?,?)').run(quizUser.id,'https://example.com/'+i,'Item '+i,'external',nowS(),nowS());
  await withQuizAuth(quizUser,async()=>{
    const [updateStatus]=await x.call('POST','/api/library',{items:[{url:'https://example.com/1',title:'Updated',provider:'external'}]},quizAuth);
    assert.equal(updateStatus,200);
    const [limitStatus,limit]=await x.call('POST','/api/library',{items:[{url:'https://example.com/new',title:'New item',provider:'external'}]},quizAuth);
    assert.equal(limitStatus,409);assert.match(limit.detail,/500 saved items/);
    assert.equal(x.db.prepare('SELECT count(*) n FROM reader_library_items WHERE user_id=?').get(quizUser.id).n,500);
  });
});


test('account library can clear all rows for only the authenticated account',async()=>{
  const x=make();
  for(let i=0;i<3;i++)x.db.prepare('INSERT INTO reader_library_items(user_id,url,title,provider,saved_at,updated_at) VALUES(?,?,?,?,?,?)').run(quizUser.id,'https://example.com/'+i,'Item '+i,'external',nowS(),nowS());
  const other={id:'clear-other-user',user_metadata:{}};
  await withQuizAuth(other,async()=>{
    const [status,result]=await x.call('DELETE','/api/library?clear=1',undefined,quizAuth);
    assert.equal(status,200);assert.equal(result.removed,0);
  });
  await withQuizAuth(quizUser,async()=>{
    const [status,result]=await x.call('DELETE','/api/library?clear=1',undefined,quizAuth);
    assert.equal(status,200);assert.equal(result.removed,3);
    const [readStatus,rows]=await x.call('GET','/api/library',undefined,quizAuth);
    assert.equal(readStatus,200);assert.deepEqual(rows,[]);
  });
});


test('account anime watchlist sync is private, validates data and propagates deletion tombstones',async()=>{
  const x=make(),cover='https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx1.jpg';
  const items=[
    {id:101,title:'Cowboy Bebop',cover,status:'Completed',rating:9,note:'Great soundtrack',updatedAt:'2026-12-27T12:00:00.000Z'},
    {id:102,title:'Mob Psycho 100',cover:'',status:'Watching',rating:8,note:'',updatedAt:'2026-12-27T13:00:00.000Z'}
  ];
  let [status,data]=await x.call('GET','/api/watchlist');assert.equal(status,401);
  [status,data]=await x.call('POST','/api/watchlist',{items},quizAuth);assert.equal(status,401);
  [status,data]=await x.call('DELETE','/api/watchlist?clear=1',undefined,quizAuth);assert.equal(status,401);
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('POST','/api/watchlist',{items},quizAuth);
    assert.equal(status,200);assert.equal(data.received,2);
    [status,data]=await x.call('GET','/api/watchlist',undefined,quizAuth);
    assert.equal(status,200);assert.equal(data.length,2);
    assert.equal(data.find(v=>v.id===101).cover,cover);
    assert.equal(data.find(v=>v.id===101).rating,9);
    assert.equal(data.find(v=>v.id===101).isDeleted,false);
    assert.equal(Object.hasOwn(data[0],'user_id'),false);
    [status,data]=await x.call('POST','/api/watchlist',{items:[{...items[0],status:'Dropped',rating:4,note:'Changed',updatedAt:'2026-12-28T12:00:00.000Z'}]},quizAuth);
    assert.equal(status,200);
    [status,data]=await x.call('GET','/api/watchlist',undefined,quizAuth);
    assert.equal(data.find(v=>v.id===101).status,'Dropped');
    assert.equal(data.find(v=>v.id===101).note,'Changed');
    [status,data]=await x.call('POST','/api/watchlist',{items:[{...items[0],isDeleted:true,updatedAt:'2026-12-28T14:00:00.000Z'}]},quizAuth);
    assert.equal(status,200);
    [status,data]=await x.call('GET','/api/watchlist',undefined,quizAuth);
    assert.equal(data.find(v=>v.id===101).isDeleted,true);
    [status,data]=await x.call('POST','/api/watchlist',{items:[{...items[0],title:'Stale device copy',updatedAt:'2026-12-27T12:30:00.000Z'}]},quizAuth);
    assert.equal(status,200);
    [status,data]=await x.call('GET','/api/watchlist',undefined,quizAuth);
    assert.equal(data.find(v=>v.id===101).isDeleted,true);
    assert.notEqual(data.find(v=>v.id===101).title,'Stale device copy');
  });
  const other={id:'another-watchlist-user',user_metadata:{}};
  await withQuizAuth(other,async()=>{
    [status,data]=await x.call('GET','/api/watchlist',undefined,quizAuth);
    assert.equal(status,200);assert.deepEqual(data,[]);
    [status,data]=await x.call('DELETE','/api/watchlist?clear=1',undefined,quizAuth);
    assert.equal(status,200);assert.equal(data.removed,0);
  });
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('DELETE','/api/watchlist?clear=1',undefined,quizAuth);
    assert.equal(status,200);assert.equal(data.removed,2);
    [status,data]=await x.call('GET','/api/watchlist',undefined,quizAuth);
    assert.deepEqual(data,[]);
  });
});

test('account anime watchlist rejects invalid IDs, fields, image hosts, dates, duplicates and oversized batches',async()=>{
  const x=make(),base={id:201,title:'Valid anime',status:'Watching',rating:0,note:'',updatedAt:'2026-12-27T12:00:00.000Z'};
  const bad=[
    {...base,id:0},
    {...base,title:''},
    {...base,status:'Rewatching'},
    {...base,rating:11},
    {...base,rating:'8'},
    {...base,note:{unexpected:true}},
    {...base,isDeleted:'true'},
    {...base,note:'x'.repeat(501)},
    {...base,cover:'http://s4.anilist.co/cover.jpg'},
    {...base,cover:'https://evil.example/cover.jpg'},
    {...base,updatedAt:'not-a-date'}
  ];
  await withQuizAuth(quizUser,async()=>{
    for(const item of bad){const [status]=await x.call('POST','/api/watchlist',{items:[item]},quizAuth);assert.equal(status,400)}
    const duplicate={...base,id:202};
    const [duplicateStatus]=await x.call('POST','/api/watchlist',{items:[duplicate,duplicate]},quizAuth);assert.equal(duplicateStatus,400);
    const [largeStatus]=await x.call('POST','/api/watchlist',{items:Array.from({length:51},(_,i)=>({...base,id:300+i}))},quizAuth);assert.equal(largeStatus,400);
    const [badClear]=await x.call('DELETE','/api/watchlist',undefined,quizAuth);assert.equal(badClear,400);
  });
});

test('account anime watchlist enforces 500 active entries and 1,500 retained records',async()=>{
  const x=make();
  for(let i=1;i<=500;i++)x.db.prepare('INSERT INTO reader_anime_watchlist(user_id,anime_id,title,status,updated_at) VALUES(?,?,?,?,?)').run(quizUser.id,i,'Anime '+i,'Watching',nowS());
  await withQuizAuth(quizUser,async()=>{
    const [blocked]=await x.call('POST','/api/watchlist',{items:[{id:501,title:'New anime',status:'Watching'}]},quizAuth);
    assert.equal(blocked,409);
    const [replacement]=await x.call('POST','/api/watchlist',{items:[{id:1,title:'Anime 1',status:'Watching',isDeleted:true},{id:501,title:'New anime',status:'Watching'}]},quizAuth);
    assert.equal(replacement,200);
    assert.equal(x.db.prepare('SELECT count(*) n FROM reader_anime_watchlist WHERE user_id=? AND is_deleted=0').get(quizUser.id).n,500);
  });
  const y=make();
  for(let i=1;i<=1500;i++)y.db.prepare('INSERT INTO reader_anime_watchlist(user_id,anime_id,title,status,is_deleted,updated_at) VALUES(?,?,?,?,?,?)').run(quizUser.id,i,'Anime '+i,'Watching',1,nowS());
  await withQuizAuth(quizUser,async()=>{
    const [blockedStatus,blocked]=await y.call('POST','/api/watchlist',{items:[{id:1600,title:'New anime',status:'Watching'}]},quizAuth);
    assert.equal(blockedStatus,409);
    assert.match(blocked.detail,/1,500/);
  });
});

test('anime watchlist migration is additive, repeatable and present in the fresh schema',()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(root+'tests/fixtures/original-schema.sql','utf8'));
  const migration=fs.readFileSync(root+'worker/anime-watchlist-migration.sql','utf8');
  db.exec(migration);db.exec(migration);
  const cols=db.prepare('PRAGMA table_info(reader_anime_watchlist)').all().map(x=>x.name);
  assert.deepEqual(cols,['user_id','anime_id','title','cover','status','rating','note','is_deleted','updated_at']);
  const fresh=make();
  assert.ok(fresh.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='reader_anime_watchlist'").get());
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});


test('reader social migration is additive and repeatable',()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(root+'tests/fixtures/original-schema.sql','utf8'));
  const migration=fs.readFileSync(root+'worker/reader-social-reviews-migration.sql','utf8');
  db.exec(migration);db.exec(migration);
  for(const table of ['reader_follows','reader_reviews','reader_blocks','reader_content_reports'])assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").get(table));
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  assert.throws(()=>db.prepare('INSERT INTO reader_follows VALUES(?,?,?)').run('same','same',1));
  assert.throws(()=>db.prepare("INSERT INTO reader_reviews(user_id,media_type,media_id,title,rating,created_at,updated_at) VALUES('u','ANIME',1,'X',11,1,1)").run());
});

test('reader follows require accounts, prevent self/duplicate follows and return public counts and lists',async()=>{
  const x=make();
  let [status,data]=await x.call('POST','/api/follows',{target_user_id:'reader-two'});assert.equal(status,401);
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('POST','/api/follows',{target_user_id:quizUser.id},quizAuth);assert.equal(status,400);
    x.db.prepare('INSERT INTO quiz_profiles(user_id,display_name,updated_at) VALUES(?,?,?)').run('reader-two','Second Reader',nowS());
    [status,data]=await x.call('POST','/api/follows',{target_user_id:'reader-two'},quizAuth);assert.equal(status,200);assert.equal(data.following,true);
    [status,data]=await x.call('POST','/api/follows',{target_user_id:'reader-two'},quizAuth);assert.equal(status,200);
    assert.equal(x.db.prepare('SELECT count(*) n FROM reader_follows').get().n,1);
    [status,data]=await x.call('GET','/api/follows/counts?user_id=reader-two');assert.equal(status,200);assert.deepEqual(data,{followers:1,following:0});
    [status,data]=await x.call('GET','/api/follows?user_id=reader-two&direction=followers');assert.equal(status,200);assert.equal(data.length,1);assert.equal(data[0].user_id,quizUser.id);
    [status,data]=await x.call('DELETE','/api/follows?target_user_id=reader-two',undefined,quizAuth);assert.equal(status,200);assert.equal(data.removed,1);
    [status,data]=await x.call('GET','/api/follows/counts?user_id=reader-two');assert.deepEqual(data,{followers:0,following:0});
  });
});

test('reader blocks remove mutual follows and hide blocked profiles and reviews for signed-in readers',async()=>{
  const x=make(),stamp=nowS();
  x.db.prepare('INSERT INTO quiz_profiles(user_id,display_name,updated_at) VALUES(?,?,?)').run('reader-two','Second Reader',stamp);
  x.db.prepare('INSERT INTO reader_follows(follower_id,following_id,created_at) VALUES(?,?,?)').run(quizUser.id,'reader-two',stamp);
  x.db.prepare('INSERT INTO reader_follows(follower_id,following_id,created_at) VALUES(?,?,?)').run('reader-two',quizUser.id,stamp);
  x.db.prepare("INSERT INTO reader_reviews(user_id,media_type,media_id,title,rating,created_at,updated_at) VALUES('reader-two','ANIME',77,'Blocked review',8,?,?)").run(stamp,stamp);
  x.db.prepare("INSERT INTO reader_reviews(user_id,media_type,media_id,title,rating,created_at,updated_at) VALUES(?, 'ANIME',77,'My review',9,?,?)").run(quizUser.id,stamp,stamp);
  let [status,data]=await x.call('POST','/api/blocks',{target_user_id:'reader-two'});assert.equal(status,401);
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('POST','/api/blocks',{target_user_id:quizUser.id},quizAuth);assert.equal(status,400);
    [status,data]=await x.call('POST','/api/blocks',{target_user_id:'reader-two'},quizAuth);assert.equal(status,200);assert.equal(data.blocked,true);
    assert.equal(x.db.prepare('SELECT count(*) n FROM reader_follows WHERE (follower_id=? AND following_id=?) OR (follower_id=? AND following_id=?)').get(quizUser.id,'reader-two','reader-two',quizUser.id).n,0);
    [status,data]=await x.call('GET','/api/blocks',undefined,quizAuth);assert.equal(status,200);assert.equal(data.length,1);assert.equal(data[0].user_id,'reader-two');
    [status,data]=await x.call('GET','/api/readers/reader-two',undefined,quizAuth);assert.equal(status,404);
    [status,data]=await x.call('GET','/api/readers/reader-two/reviews',undefined,quizAuth);assert.equal(status,404);
    [status,data]=await x.call('GET','/api/follows?user_id=reader-two&direction=followers',undefined,quizAuth);assert.equal(status,404);
    [status,data]=await x.call('GET','/api/follows/status?user_ids=reader-two',undefined,quizAuth);assert.equal(status,200);assert.deepEqual(data.following_user_ids,[]);
    [status,data]=await x.call('GET','/api/reviews?type=ANIME&media_id=77',undefined,quizAuth);assert.equal(status,200);assert.equal(data.review_count,1);assert.equal(data.reviews[0].user_id,quizUser.id);
    [status,data]=await x.call('POST','/api/follows',{target_user_id:'reader-two'},quizAuth);assert.equal(status,404);
    [status,data]=await x.call('DELETE','/api/blocks?target_user_id=reader-two',undefined,quizAuth);assert.equal(status,200);assert.equal(data.blocked,false);
    [status,data]=await x.call('GET','/api/readers/reader-two',undefined,quizAuth);assert.equal(status,200);
  });
  [status,data]=await x.call('GET','/api/reviews?type=ANIME&media_id=77');assert.equal(status,200);assert.equal(data.review_count,2);
});
test('reader activity feed is authenticated and excludes blocked followed readers',async()=>{
  const x=make(),stamp=nowS();
  x.db.prepare('INSERT INTO quiz_profiles(user_id,display_name,updated_at) VALUES(?,?,?)').run('reader-two','Second Reader',stamp);
  x.db.prepare('INSERT INTO reader_follows(follower_id,following_id,created_at) VALUES(?,?,?)').run(quizUser.id,'reader-two',stamp);
  x.db.prepare("INSERT INTO reader_reviews(user_id,media_type,media_id,title,rating,review,created_at,updated_at) VALUES('reader-two','ANIME',99,'Feed Anime',8,'Fresh review',?,?)").run(stamp,stamp);
  let [status,data]=await x.call('GET','/api/social/feed');assert.equal(status,401);
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('GET','/api/social/feed?limit=10',undefined,quizAuth);
    assert.equal(status,200);assert.equal(data.length,1);assert.equal(data[0].user_id,'reader-two');assert.equal(data[0].title,'Feed Anime');
    x.db.prepare('INSERT INTO reader_blocks(blocker_id,blocked_id,created_at) VALUES(?,?,?)').run(quizUser.id,'reader-two',stamp);
    [status,data]=await x.call('GET','/api/social/feed?limit=10',undefined,quizAuth);
    assert.equal(status,200);assert.equal(data.length,0);
  });
});
test('content reports are authenticated, target-validated, deduplicated and kept private',async()=>{
  const x=make(),stamp=nowS();
  x.db.prepare('INSERT INTO quiz_profiles(user_id,display_name,updated_at) VALUES(?,?,?)').run('reader-two','Second Reader',stamp);
  x.db.prepare("INSERT INTO reader_reviews(user_id,media_type,media_id,title,rating,created_at,updated_at) VALUES('reader-two','MANGA',88,'Reported manga',4,?,?)").run(stamp,stamp);
  let [status,data]=await x.call('POST','/api/reports',{content_type:'PROFILE',target_user_id:'reader-two',reason:'HARASSMENT'});assert.equal(status,401);
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('POST','/api/reports',{content_type:'PROFILE',target_user_id:quizUser.id,reason:'OTHER'},quizAuth);assert.equal(status,400);
    [status,data]=await x.call('POST','/api/reports',{content_type:'PROFILE',target_user_id:'missing-reader',reason:'OTHER'},quizAuth);assert.equal(status,404);
    [status,data]=await x.call('POST','/api/reports',{content_type:'PROFILE',target_user_id:'reader-two',reason:'HARASSMENT',details:'Repeated targeted abuse.'},quizAuth);assert.equal(status,200);assert.equal(data.received,true);
    [status,data]=await x.call('POST','/api/reports',{content_type:'PROFILE',target_user_id:'reader-two',reason:'HARASSMENT'},quizAuth);assert.equal(status,200);
    assert.equal(x.db.prepare("SELECT count(*) n FROM reader_content_reports WHERE content_type='PROFILE'").get().n,1);
    [status,data]=await x.call('POST','/api/reports',{content_type:'REVIEW',target_user_id:'reader-two',media_type:'MANGA',media_id:88,reason:'SPAM',details:'Suspicious promotion.'},quizAuth);assert.equal(status,200);
    assert.equal(x.db.prepare("SELECT count(*) n FROM reader_content_reports WHERE content_type='REVIEW' AND media_type='MANGA' AND media_id=88").get().n,1);
  });
  assert.equal(x.db.prepare('SELECT count(*) n FROM reader_content_reports').get().n,2);
  assert.equal(x.db.prepare("SELECT count(*) n FROM reader_content_reports WHERE status='OPEN'").get().n,2);
});
test('reader profiles expose only public fields and authenticated follow status',async()=>{
  const x=make();
  x.db.prepare('INSERT INTO quiz_profiles(user_id,display_name,avatar_character_name,avatar_character_url,updated_at) VALUES(?,?,?,?,?)')
    .run('reader-two','Second Reader','Luffy','https://cdn.myanimelist.net/images/characters/1/1.jpg',nowS());
  x.db.prepare('INSERT INTO reader_follows(follower_id,following_id,created_at) VALUES(?,?,?)').run(quizUser.id,'reader-two',nowS());
  let [status,data]=await x.call('GET','/api/readers/reader-two');
  assert.equal(status,200);assert.equal(data.display_name,'Second Reader');assert.equal(data.followers,1);assert.equal(data.following,0);
  assert.equal(Object.hasOwn(data,'email'),false);
  [status,data]=await x.call('GET','/api/follows/status?user_ids=reader-two');assert.equal(status,401);
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('GET','/api/follows/status?user_ids=reader-two',undefined,quizAuth);
    assert.equal(status,200);assert.deepEqual(data.following_user_ids,['reader-two']);
    [status,data]=await x.call('GET','/api/follows/status?user_ids='+quizUser.id,undefined,quizAuth);
    assert.equal(status,400);
    [status,data]=await x.call('GET','/api/readers/missing-reader');
    assert.equal(status,404);
    [status,data]=await x.call('GET','/api/readers/missing-reader/reviews');
    assert.equal(status,404);
  });
});
test('anime and manga reviews are public, account-owned, editable and independently aggregated',async()=>{
  const x=make(),cover='https://s4.anilist.co/file/anilistcdn/media/manga/cover/medium/bx42.jpg';
  let [status,data]=await x.call('POST','/api/reviews',{type:'MANGA',media_id:42,title:'Example Manga',cover,rating:9,review:'Excellent story.',spoiler:false});assert.equal(status,401);
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('POST','/api/reviews',{type:'MANGA',media_id:42,title:'Example Manga',cover,rating:9,review:'Excellent story.',spoiler:false},quizAuth);
    assert.equal(status,200);
    [status,data]=await x.call('GET','/api/reviews?type=MANGA&media_id=42',undefined,quizAuth);assert.equal(status,200);assert.equal(data.review_count,1);assert.equal(data.average_rating,9);assert.equal(data.reviews[0].review,'Excellent story.');assert.equal(data.my_review.rating,9);
    [status,data]=await x.call('GET','/api/readers/'+quizUser.id+'/reviews?limit=10',undefined,quizAuth);assert.equal(status,200);assert.equal(data.length,1);assert.equal(data[0].media_type,'MANGA');assert.equal(data[0].media_id,42);assert.equal(Object.hasOwn(data[0],'email'),false);
    [status,data]=await x.call('POST','/api/reviews',{type:'MANGA',media_id:42,title:'Example Manga',cover,rating:7,review:'Revised review.',spoiler:true},quizAuth);
    assert.equal(status,200);
    [status,data]=await x.call('GET','/api/reviews?type=MANGA&media_id=42',undefined,quizAuth);assert.equal(data.review_count,1);assert.equal(data.average_rating,7);assert.equal(data.reviews[0].spoiler,true);assert.equal(data.my_review.rating,7);assert.equal(data.my_review.spoiler,true);
  });
  [status,data]=await x.call('GET','/api/reviews?type=MANGA&media_id=42');assert.equal(status,200);assert.equal(data.my_review,null);
  const other={id:'reviewer-two',user_metadata:{display_name:'Second Reader'}};
  await withQuizAuth(other,async()=>{
    [status,data]=await x.call('POST','/api/reviews',{type:'MANGA',media_id:42,title:'Example Manga',rating:9,review:'Also good.'},quizAuth);assert.equal(status,200);
    [status,data]=await x.call('POST','/api/reviews',{type:'ANIME',media_id:42,title:'Example Anime',rating:10,review:'Different media type.'},quizAuth);assert.equal(status,200);
    [status,data]=await x.call('GET','/api/reviews?type=MANGA&media_id=42',undefined,quizAuth);assert.equal(data.review_count,2);assert.equal(data.average_rating,8);assert.equal(data.my_review.rating,9);
    [status,data]=await x.call('GET','/api/reviews?type=ANIME&media_id=42');assert.equal(data.review_count,1);assert.equal(data.average_rating,10);
    [status,data]=await x.call('DELETE','/api/reviews?type=MANGA&media_id=42',undefined,quizAuth);assert.equal(status,200);assert.equal(data.removed,1);
    [status,data]=await x.call('GET','/api/reviews?type=MANGA&media_id=42',undefined,quizAuth);assert.equal(data.review_count,1);assert.equal(data.reviews[0].user_id,quizUser.id);assert.equal(data.my_review,null);
  });
  await withQuizAuth(quizUser,async()=>{
    [status]=await x.call('POST','/api/reviews',{type:'MOVIE',media_id:42,title:'Bad type',rating:8},quizAuth);assert.equal(status,400);
    [status]=await x.call('POST','/api/reviews',{type:'ANIME',media_id:42,title:'Bad rating',rating:11},quizAuth);assert.equal(status,400);
    [status]=await x.call('POST','/api/reviews',{type:'ANIME',media_id:43,title:'Bad cover',cover:'https://evil.example/a.jpg',rating:8},quizAuth);assert.equal(status,400);
  });
});

test('membership entitlements default to free, are server-owned, expire correctly and keep verification separate',async()=>{
  const x=make();
  let [status,data]=await x.call('GET','/api/entitlements');
  assert.equal(status,401);
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('GET','/api/entitlements',undefined,quizAuth);
    assert.equal(status,200);assert.deepEqual(data,{plan:'free',premium:false,creator:false,verified:false});
  });
  const grant=await bridge(x,{action:'set_entitlement',user_id:quizUser.id,entitlement:'premium',status:'active',source:'manual'});
  assert.equal(grant[0],200);
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('GET','/api/entitlements',undefined,quizAuth);
    assert.deepEqual(data,{plan:'premium',premium:true,creator:false,verified:false});
  });
  await bridge(x,{action:'set_entitlement',user_id:quizUser.id,entitlement:'creator_tools',status:'active',source:'creator_approval'});
  await bridge(x,{action:'set_entitlement',user_id:quizUser.id,entitlement:'verified_badge',status:'active',source:'identity_review'});
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('GET','/api/entitlements',undefined,quizAuth);
    assert.deepEqual(data,{plan:'creator',premium:true,creator:true,verified:true});
  });
  await bridge(x,{action:'set_entitlement',user_id:quizUser.id,entitlement:'verified_badge',status:'revoked',source:'identity_review'});
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await x.call('GET','/api/entitlements',undefined,quizAuth);
    assert.deepEqual(data,{plan:'creator',premium:true,creator:true,verified:false});
  });
  const other={id:'another-entitlement-user'};
  await withQuizAuth(other,async()=>{
    [status,data]=await x.call('GET','/api/entitlements',undefined,quizAuth);
    assert.deepEqual(data,{plan:'free',premium:false,creator:false,verified:false});
  });
  const expired=make();
  expired.db.prepare("INSERT INTO reader_entitlements(user_id,entitlement,status,source,starts_at,expires_at,updated_at) VALUES(?,?,?,?,?,?,?)").run(quizUser.id,'premium','active','manual',nowS()-7200,nowS()-3600,nowS());
  await withQuizAuth(quizUser,async()=>{
    [status,data]=await expired.call('GET','/api/entitlements',undefined,quizAuth);
    assert.deepEqual(data,{plan:'free',premium:false,creator:false,verified:false});
  });
});

test('membership entitlement grants require the signed private Studio bridge and reject invalid claims',async()=>{
  const x=make();
  const raw=JSON.stringify({action:'set_entitlement',user_id:quizUser.id,entitlement:'premium',status:'active'});
  let [status]=await x.call('POST','/api/studio/bridge',undefined,{},raw);
  assert.equal(status,401);
  for(const payload of [
    {action:'set_entitlement',user_id:'',entitlement:'premium',status:'active'},
    {action:'set_entitlement',user_id:quizUser.id,entitlement:'root',status:'active'},
    {action:'set_entitlement',user_id:quizUser.id,entitlement:'premium',status:'active',source:'browser'},
    {action:'set_entitlement',user_id:quizUser.id,entitlement:'premium',status:'active',starts_at:'yesterday'},
    {action:'set_entitlement',user_id:quizUser.id,entitlement:'premium',status:'active',starts_at:nowS(),expires_at:nowS()-1}
  ]){
    const result=await bridge(x,payload);
    assert.equal(result[0],400);
  }
});

test('membership entitlements migration is additive, repeatable and present in the fresh schema',()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(root+'tests/fixtures/original-schema.sql','utf8'));
  const migration=fs.readFileSync(root+'worker/membership-entitlements-migration.sql','utf8');
  db.exec(migration);db.exec(migration);
  const cols=db.prepare('PRAGMA table_info(reader_entitlements)').all().map(x=>x.name);
  assert.deepEqual(cols,['user_id','entitlement','status','source','starts_at','expires_at','updated_at']);
  const fresh=make();
  assert.ok(fresh.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='reader_entitlements'").get());
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('spoiler-marked debate posts and replies are omitted until an explicit reveal query',async()=>{
 const x=make();let s,d;
 await withQuizAuth(quizUser,async()=>{
  [s,d]=await x.call('POST','/api/community/debates',{title:'Do spoilers improve storytelling?',anime_title:'Example'},quizAuth);const id=d.id;
  [s,d]=await x.call('POST','/api/community/debates/'+id+'/posts',{side:'PRO',body:'A detailed argument that deliberately includes a major plot reveal.',spoiler:true},quizAuth);const post=d.id;
  [s,d]=await x.call('POST','/api/community/debate-posts/'+post+'/replies',{body:'This reply also contains a major plot reveal.',spoiler:true},quizAuth);assert.equal(s,201);const reply=d.id;
  [s,d]=await x.call('GET','/api/community/debates/'+id+'/posts');assert.equal(d[0].body,'');
  [s,d]=await x.call('GET','/api/community/debate-posts/'+post+'/replies');assert.equal(d[0].body,'');
  [s,d]=await x.call('GET','/api/community/debates/'+id+'/posts?reveal_id='+post+'');assert.match(d[0].body,/major plot reveal/);
  [s,d]=await x.call('GET','/api/community/debate-posts/'+post+'/replies?reveal_id='+reply+'');assert.match(d[0].body,/major plot reveal/);
 });
});

test('community debates support arguments, replies, voting and moderation',async()=>{
 const x=make();let s,d;
 await withQuizAuth(quizUser,async()=>{
  [s,d]=await x.call('POST','/api/community/debates',{title:'Is the original ending better?',anime_title:'Anime X'},quizAuth);assert.equal(s,201);const id=d.id;
  [s,d]=await x.call('POST','/api/community/debates/'+id+'/posts',{side:'PRO',body:'The original ending has stronger character development and thematic closure.',spoiler:true},quizAuth);assert.equal(s,200);const post=d.id;
  [s,d]=await x.call('POST','/api/community/debates/'+id+'/vote',{side:'PRO'},quizAuth);assert.equal(s,200);
  [s,d]=await x.call('POST','/api/community/debate-posts/'+post+'/replies',{body:'I agree with the character arc argument and its final decision.',spoiler:true},quizAuth);assert.equal(s,201);const reply=d.id;
  [s,d]=await x.call('GET','/api/community/debates/'+id+'/posts');assert.equal(d.length,1);assert.equal(d[0].spoiler,1);
  [s,d]=await x.call('GET','/api/community/debate-posts/'+post+'/replies');assert.equal(d.length,1);assert.equal(d[0].spoiler,1);assert.equal(Object.hasOwn(d[0],'user_id'),false);
  [s,d]=await x.call('POST','/api/community/reports',{target_type:'DEBATE_REPLY',target_id:reply,reason:'SPOILERS'},quizAuth);assert.equal(s,201);
  [s,d]=await x.call('GET','/api/community/debates');assert.equal(d.length,1);assert.equal(d[0].post_count,1);assert.equal(d[0].vote_count,1);assert.equal(d[0].pro_votes,1);assert.equal(d[0].con_votes,0);assert.equal(Object.hasOwn(d[0],'creator_id'),false);
 });
 [s,d]=await bridge(x,{action:'list_community_reports'});assert.equal(s,200);assert.equal(d.reports.length,1);
 [s]=await bridge(x,{action:'moderate_debate',id:1,status:'locked'});assert.equal(s,200);
 [s,d]=await x.call('GET','/api/community/debates/1/posts');assert.equal(d.length,1,'locked debates remain readable');
 await withQuizAuth(quizUser,async()=>{[s]=await x.call('POST','/api/community/debates/1/posts',{side:'CON',body:'A valid counterargument with enough text to pass validation.'},quizAuth);assert.equal(s,404)});
 [s]=await bridge(x,{action:'moderate_debate',id:1,status:'hidden'});assert.equal(s,200);
 [s,d]=await x.call('GET','/api/community/debates/1/posts');assert.equal(d.length,0,'hidden debate posts must not be retrievable by direct URL');
 [s,d]=await x.call('GET','/api/community/debate-posts/1/replies');assert.equal(d.length,0,'replies under a hidden debate must not be retrievable');
 [s]=await bridge(x,{action:'moderate_debate',id:1,status:'open'});assert.equal(s,200);
 [s]=await bridge(x,{action:'moderate_debate_post',id:1,status:'hidden'});assert.equal(s,200);
 await withQuizAuth(quizUser,async()=>{[s,d]=await x.call('POST','/api/community/debates/1/posts',{side:'PRO',body:'Attempting to overwrite a moderated post with replacement text.'},quizAuth);assert.equal(s,409,'author edits must not unhide moderated content')});
 [s,d]=await x.call('GET','/api/community/debates/1/posts');assert.equal(d.length,0,'a hidden post must remain hidden after an author edit attempt');
 [s,d]=await x.call('GET','/api/community/debate-posts/1/replies');assert.equal(d.length,0,'replies under a hidden post must not be retrievable');
});

test('public tier lists support ranked items, one vote per reader and moderation',async()=>{
 const x=make();let s,d,id;
 await withQuizAuth(quizUser,async()=>{
  [s,d]=await x.call('POST','/api/community/tier-lists',{title:'My starter anime tiers',description:'Personal picks',items:[{media_id:101,title:'Anime A',tier:'S'},{media_id:102,title:'Anime B',tier:'A'}]},quizAuth);assert.equal(s,201);id=d.id;
  [s,d]=await x.call('GET','/api/community/tier-lists');assert.equal(d.length,1);assert.equal(Object.hasOwn(d[0],'creator_id'),false);
  [s,d]=await x.call('GET','/api/community/tier-lists/'+id);assert.equal(s,200);assert.equal(d.title,'My starter anime tiers');assert.equal(d.votes,0);
  [s,d]=await x.call('POST','/api/community/tier-lists',{title:'Private list',visibility:'private',items:[{media_id:103,title:'Private anime',tier:'B'}]},quizAuth);assert.equal(s,201);const privateId=d.id;
  [s,d]=await x.call('GET','/api/community/tier-lists/'+privateId);assert.equal(s,404,'private lists must not be exposed by share URLs');
  [s,d]=await x.call('GET','/api/community/tier-lists/'+id+'/items');assert.equal(d.length,2);assert.equal(d[0].tier,'S');
  [s,d]=await x.call('POST','/api/community/tier-lists/'+id+'/vote',{},quizAuth);assert.equal(s,200);assert.equal(d.votes,1);
  [s,d]=await x.call('POST','/api/community/tier-lists/'+id+'/vote',{},quizAuth);assert.equal(d.votes,1);
  [s]=await x.call('POST','/api/community/reports',{target_type:'TIER_LIST',target_id:id,reason:'OTHER'},quizAuth);assert.equal(s,201);
 });
 [s]=await bridge(x,{action:'moderate_tier_list',id,status:'hidden'});assert.equal(s,200);
 [s,d]=await x.call('GET','/api/community/tier-lists');assert.equal(d.length,0);
});

test('daily Detective cases keep answers private, reveal progressive hints and rank solved readers',async()=>{
 const x=make(),day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());let s,d;
 [s,d]=await x.call('GET','/api/detective/daily');assert.equal(d.available,false);
 [s]=await bridge(x,{action:'publish_detective_case',day_key:'2026-02-30',title:'Invalid date',clues:['A clue','Another clue'],hints:['A hint'],answer_media_id:21,answer_title:'One Piece',explanation:'This is a sufficiently detailed explanation.',source_title:'Official source',source_url:'https://example.com/source'});assert.equal(s,400,'impossible calendar dates must be rejected');
 [s]=await bridge(x,{action:'publish_detective_case',day_key:day,title:'The Missing Symbol',clues:['The protagonist carries a straw hat.','The crew searches for a legendary treasure.'],hints:['Think of a pirate crew.','The answer is a long-running shonen series.'],answer_media_id:21,answer_title:'One Piece',explanation:'The clues point to the Straw Hat crew and their search for the One Piece.',source_title:'Official One Piece site',source_url:'https://example.com/source'});assert.equal(s,200);
 [s,d]=await x.call('GET','/api/detective/daily');assert.equal(d.available,true);assert.equal(Object.hasOwn(d,'answer_title'),false);assert.equal(Object.hasOwn(d,'source_url'),false);
 await withQuizAuth(quizUser,async()=>{
  [s,d]=await x.call('POST','/api/detective/hint',{},quizAuth);assert.equal(s,200);assert.equal(d.hints_used,1);
  [s,d]=await x.call('POST','/api/detective/answer',{media_id:22},quizAuth);assert.equal(d.correct,false);
  [s,d]=await x.call('POST','/api/detective/hint',{},quizAuth);assert.equal(d.hints_used,2);
  [s,d]=await x.call('POST','/api/detective/answer',{media_id:21},quizAuth);assert.equal(d.solved,true);assert.equal(d.answer,'One Piece');assert.equal(d.points,75);assert.equal(d.source_url,'https://example.com/source');
  [s,d]=await x.call('GET','/api/detective/leaderboard');assert.equal(d.length,0);x.db.prepare('UPDATE quiz_profiles SET leaderboard_opt_in=1 WHERE user_id=?').run(quizUser.id);[s,d]=await x.call('GET','/api/detective/leaderboard');assert.equal(d.length,1);assert.equal(d[0].rank,1);
 });
});

test('curated character relationships enforce provenance and spoiler filters',async()=>{
 const x=make();let s,d;
 [s]=await bridge(x,{action:'upsert_character_relationships',items:[{anime_id:200,character_a_id:1,character_a_name:'A',character_b_id:2,character_b_name:'B',relation_type:'rivalry',notes:'A documented rivalry.',evidence_note:'Episode guide describes the rivalry directly.',source_title:'Official episode guide',source_url:'https://example.com/episode-guide',spoiler_level:'major',season_number:2,episode_number:4,confidence:0.95,status:'published'}]});assert.equal(s,200);
 [s]=await bridge(x,{action:'upsert_character_relationships',items:[{anime_id:200,character_a_id:5,character_a_name:'C',character_b_id:6,character_b_name:'D',relation_type:'friendship',source_title:'Guide',source_url:'https://example.com/no-evidence',spoiler_level:'none',confidence:0.8,status:'published'}]});assert.equal(s,400,'published relationships require an editorial evidence note');
 [s,d]=await x.call('GET','/api/anime/relationships?anime_id=200&spoiler=none');assert.equal(d.length,0);
 [s,d]=await x.call('GET','/api/anime/relationships?anime_id=200&spoiler=major');assert.equal(d.length,1);assert.equal(d[0].relation_type,'rivalry');assert.equal(d[0].evidence_note,'Episode guide describes the rivalry directly.');
 [s]=await bridge(x,{action:'upsert_character_relationships',items:[{anime_id:200,character_a_id:1,character_a_name:'A',character_b_id:1,character_b_name:'A',relation_type:'friendship',source_title:'Guide',source_url:'https://example.com',spoiler_level:'none',confidence:1,status:'published'}]});assert.equal(s,400);
 [s]=await bridge(x,{action:'upsert_character_relationships',items:[{anime_id:201,character_a_id:10,character_a_name:'Relena',character_b_id:11,character_b_name:'Zechs',relation_type:'family',notes:'Relena — Younger Sister of — Zechs',evidence_note:'ACDB relation record for Relena and Zechs, younger sister of.',source_license:'ODbL-1.0',source_credit:'Anime Characters Database (ACDB), ODbL-1.0',source_title:'Anime Characters Database (ODbL)',source_url:'https://www.animecharactersdatabase.com/relationsgraph.php?id=14003&nested',spoiler_level:'major',confidence:0.7,status:'pending'}]});assert.equal(s,200);
 [s,d]=await x.call('GET','/api/anime/relationships/odbl-export');assert.equal(s,200);assert.equal(d.license,'ODbL-1.0');assert.equal(d.license_url,'https://opendatacommons.org/licenses/odbl/1-0/');assert.equal(d.attribution,'Anime Characters Database (ACDB)');assert.equal(d.rows.length,1);assert.equal(d.total,1);assert.equal(d.next_offset,null);assert.equal(d.rows[0].source_license,'ODbL-1.0');assert.equal(d.rows[0].status,'pending');
 [s,d]=await bridge(x,{action:'list_character_relationship_candidates',status:'pending',source_license:'ODbL-1.0',limit:50,offset:0});assert.equal(s,200);assert.equal(d.total,1);assert.equal(d.rows[0].id>0,true);
 [s,d]=await bridge(x,{action:'moderate_character_relationship_candidates',ids:[d.rows[0].id],status:'published'});assert.equal(s,200);assert.equal(d.updated,1);
 [s,d]=await bridge(x,{action:'upsert_character_relationships',items:[{anime_id:201,character_a_id:10,character_a_name:'Relena',character_b_id:11,character_b_name:'Zechs',relation_type:'family',notes:'Changed duplicate',evidence_note:'Duplicate source import must not overwrite the reviewed row.',source_license:'ODbL-1.0',source_credit:'Anime Characters Database (ACDB), ODbL-1.0',source_title:'Anime Characters Database (ODbL)',source_url:'https://www.animecharactersdatabase.com/relationsgraph.php?id=14003&nested',spoiler_level:'major',confidence:0.7,status:'pending',ignore_existing:true}]});assert.equal(s,200);assert.equal(d.changes,0,'repeat ACDB imports should be ignored rather than duplicating or resetting moderation');
 [s,d]=await bridge(x,{action:'moderate_character_relationship_candidates',ids:[999999],status:'published'});assert.equal(s,200);assert.equal(d.updated,0);
 [s]=await bridge(x,{action:'moderate_character_relationship_candidates',ids:[1],status:'pending'});assert.equal(s,400,'bulk moderation only accepts published or rejected');
 [s,d]=await x.call('GET','/api/anime/relationships?anime_id=201&spoiler=major');assert.equal(s,200);assert.equal(d.length,1,'approved ACDB relationships become visible to readers');
 [s]=await bridge(x,{action:'upsert_character_relationships',items:[{anime_id:202,character_a_id:12,character_a_name:'E',character_b_id:13,character_b_name:'F',relation_type:'family',evidence_note:'Valid evidence note for test record.',source_license:'GPL-3.0',source_title:'Guide',source_url:'https://example.com/source',spoiler_level:'none',confidence:0.5,status:'pending'}]});assert.equal(s,400,'unknown source licenses must be rejected');
});

test('manga chapter/episode mappings and scene differences are sourced and spoiler-filtered',async()=>{
 const x=make();let s,d;
 [s]=await bridge(x,{action:'upsert_manga_mapping',manga_id:300,anime_id:301,chapter_start:1,chapter_end:1,episode_start:1,episode_end:1,mapping_type:'exact',source_title:'Guide',source_url:'https://example.com/no-evidence',spoiler_level:'none',confidence:0.8,status:'published'});assert.equal(s,400,'published mappings require an evidence note');
 [s]=await bridge(x,{action:'upsert_manga_mapping',manga_id:300,anime_id:301,chapter_start:1,chapter_end:3,episode_start:1,episode_end:2,mapping_type:'approximate',source_title:'Publisher guide',source_url:'https://example.com/mapping',evidence_note:'Publisher guide groups chapters one through three with episodes one and two.',spoiler_level:'mild',confidence:0.7,status:'published'});assert.equal(s,200);
 [s]=await bridge(x,{action:'upsert_manga_difference',manga_id:300,anime_id:301,chapter_number:2,episode_number:2,difference_type:'omitted',summary:'A short scene from the chapter is omitted from the adaptation.',evidence_note:'Episode comparison documents the omitted scene in the chapter section.',source_title:'Episode comparison',source_url:'https://example.com/difference',evidence_note:'Episode comparison documents the omitted scene in the chapter section.',spoiler_level:'major',status:'published'});assert.equal(s,200);
 [s,d]=await x.call('GET','/api/manga/adaptations?manga_id=300&spoiler=none');assert.equal(d.mappings.length,0);assert.equal(d.differences.length,0);
 [s,d]=await x.call('GET','/api/manga/adaptations?manga_id=300&spoiler=major');assert.equal(d.mappings.length,1);assert.equal(d.mappings[0].mapping_type,'approximate');assert.match(d.mappings[0].evidence_note,/Publisher guide/);assert.equal(d.differences.length,1);assert.match(d.differences[0].evidence_note,/Episode comparison/);
});

test('curated franchise timelines distinguish watch order from release dates',async()=>{
 const x=make();let s,d;
 [s]=await bridge(x,{action:'upsert_anime_timeline',franchise_id:400,franchise_title:'Example Saga',items:[{media_id:498,media_title:'No evidence',media_type:'MOVIE',release_date:'2020',watch_order:1,source_title:'Guide',source_url:'https://example.com/no-evidence',spoiler_level:'none',status:'published'}]});assert.equal(s,400,'published timeline entries require an evidence note');
 [s]=await bridge(x,{action:'upsert_anime_timeline',franchise_id:400,franchise_title:'Example Saga',items:[{media_id:499,media_title:'Bad date',media_type:'MOVIE',release_date:'2020-99',watch_order:1,chronology_note:'Invalid month should not be stored.',source_title:'Official guide',source_url:'https://example.com/date',spoiler_level:'none',status:'pending'}]});assert.equal(s,400,'invalid release months must be rejected');
 [s]=await bridge(x,{action:'upsert_anime_timeline',franchise_id:400,franchise_title:'Example Saga',items:[{media_id:401,media_title:'Prequel',media_type:'MOVIE',release_date:'2020',watch_order:1,chronology_note:'Chronologically first; release order differs.',evidence_note:'Official guide places this prequel before the main story.',source_title:'Official watch guide',source_url:'https://example.com/watch-order',spoiler_level:'none',status:'published'},{media_id:402,media_title:'Main Series',media_type:'ANIME',release_date:'2018',watch_order:2,chronology_note:'Main story.',evidence_note:'Official guide identifies this as the main story entry.',source_title:'Official watch guide',source_url:'https://example.com/watch-order',spoiler_level:'mild',status:'published'}]});assert.equal(s,200);
 [s,d]=await x.call('GET','/api/anime/timeline?franchise_id=400&spoiler=none');assert.equal(d.items.length,1);assert.equal(d.items[0].watch_order,1);assert.match(d.items[0].evidence_note,/Official guide/);
 [s,d]=await x.call('GET','/api/anime/timeline?franchise_id=400&spoiler=mild');assert.equal(d.items.length,2);assert.equal(d.items[0].release_date,'2020');
});

test('Premium graph paths and comparisons are denied to Free users and scoped to their owner',async()=>{
 const x=make();let s,d;
 await withQuizAuth(quizUser,async()=>{[s]=await x.call('GET','/api/anime/graph/paths?anime_id=200',undefined,quizAuth);assert.equal(s,403)});
 [s]=await bridge(x,{action:'set_entitlement',user_id:quizUser.id,entitlement:'premium',status:'active',source:'manual'});assert.equal(s,200);
 [s]=await bridge(x,{action:'upsert_character_relationships',items:[{anime_id:200,character_a_id:1,character_a_name:'A',character_b_id:2,character_b_name:'B',relation_type:'friendship',evidence_note:'Source documents the characters as friends.',source_title:'Guide',source_url:'https://example.com/ab',spoiler_level:'none',confidence:0.8,status:'published'},{anime_id:200,character_a_id:2,character_a_name:'B',character_b_id:3,character_b_name:'C',relation_type:'rivalry',evidence_note:'Source describes the ongoing rivalry between them.',source_title:'Guide',source_url:'https://example.com/bc',spoiler_level:'none',confidence:0.9,status:'published'},{anime_id:200,character_a_id:3,character_a_name:'C',character_b_id:4,character_b_name:'D',relation_type:'antagonism',evidence_note:'Source identifies the characters as opposing forces.',source_title:'Guide',source_url:'https://example.com/cd',spoiler_level:'major',confidence:0.95,status:'published'}]});assert.equal(s,200);
 await withQuizAuth(quizUser,async()=>{
  [s,d]=await x.call('POST','/api/anime/graph/paths',{anime_id:200,title:'Broken path',nodes:[1,99]},quizAuth);assert.equal(s,400);
  [s,d]=await x.call('POST','/api/anime/graph/paths',{anime_id:200,title:'Spoiler path hidden',nodes:[3,4],spoiler_level:'none'},quizAuth);assert.equal(s,400,'hidden spoiler edges cannot enter a no-spoiler saved path');
  [s,d]=await x.call('POST','/api/anime/graph/paths',{anime_id:200,title:'Spoiler path',nodes:[3,4],spoiler_level:'major'},quizAuth);assert.equal(s,200);
  [s,d]=await x.call('POST','/api/anime/graph/paths',{anime_id:200,title:'A to C',nodes:[1,2,3]},quizAuth);assert.equal(s,200);
  [s,d]=await x.call('GET','/api/anime/graph/paths?anime_id=200',undefined,quizAuth);assert.equal(d.length,1,'major-spoiler paths stay hidden at the default scope');const normal=d.find(x=>x.title==='A to C');assert.deepEqual(JSON.parse(normal.path_json),[1,2,3]);assert.equal(normal.spoiler_level,'none');
  [s,d]=await x.call('GET','/api/anime/graph/paths?anime_id=200&spoiler=major',undefined,quizAuth);assert.equal(d.length,2);const spoilerPath=d.find(x=>x.title==='Spoiler path');assert.equal(spoilerPath.spoiler_level,'major');
  [s,d]=await x.call('GET','/api/anime/graph/compare?anime_ids=200,201',undefined,quizAuth);assert.equal(d.length,2);assert.equal(d[0].relationships,2);assert.equal(d[0].by_type.length,2);
  [s,d]=await x.call('GET','/api/anime/graph/compare?anime_ids=200,201&spoiler=major',undefined,quizAuth);assert.equal(d[0].relationships,3);
  [s,d]=await x.call('DELETE','/api/anime/graph/paths/'+normal.id,undefined,quizAuth);assert.equal(s,200);
  [s,d]=await x.call('DELETE','/api/anime/graph/paths/'+spoilerPath.id,undefined,quizAuth);assert.equal(s,200);
 });
});

test('Creator submissions require Creator access and publish only through Studio with analytics ownership',async()=>{
 const x=make();let s,d,id;
 await withQuizAuth(quizUser,async()=>{[s]=await x.call('POST','/api/creator/submissions',{title:'A careful anime analysis',kind:'Analysis',body:'This is a source-backed draft for editorial review. '.repeat(4)},quizAuth);assert.equal(s,403)});
 [s]=await bridge(x,{action:'set_entitlement',user_id:quizUser.id,entitlement:'creator_tools',status:'active',source:'creator_approval'});assert.equal(s,200);
 [s,d]=await bridge(x,{action:'get_user_entitlements',user_id:quizUser.id});assert.equal(s,200);assert.equal(d.entitlements.find(x=>x.entitlement==='creator_tools').status,'active');
 await withQuizAuth(quizUser,async()=>{
  [s,d]=await x.call('POST','/api/creator/submissions',{title:'A careful anime analysis',kind:'Analysis',body:'This is a source-backed draft for editorial review. '.repeat(4)},quizAuth);assert.equal(s,201);id=d.id;
  [s,d]=await x.call('GET','/api/creator/submissions',undefined,quizAuth);assert.equal(d.length,1);assert.equal(d[0].status,'submitted');
  [s]=await x.call('GET','/api/creator/analytics',undefined,quizAuth);assert.equal(s,200);
 });
 [s,d]=await bridge(x,{action:'list_creator_submissions'});assert.equal(s,200);assert.equal(d.submissions.length,1);
 [s,d]=await bridge(x,{action:'publish_creator_submission',id,review_checks:{factuality:true,sources:true,originality:true,rights:true,safety:true}});assert.equal(s,409);
 [s,d]=await bridge(x,{action:'mark_creator_submission_in_review',id,studio_draft_id:'123e4567-e89b-12d3-a456-426614174000'});assert.equal(s,200);assert.equal(d.updated,1);
 const article=x.db.prepare("INSERT INTO articles(kind,title,body,studio_draft_id) VALUES('Analysis','A careful anime analysis','Reviewed and published by the private Studio editorial workflow.','123e4567-e89b-12d3-a456-426614174000')").run();
 const articleId=Number(article.lastInsertRowid);
 [s,d]=await bridge(x,{action:'complete_creator_publication',submission_id:id,article_id:articleId,studio_draft_id:'123e4567-e89b-12d3-a456-426614174000'});assert.equal(s,200);assert.equal(d.article_id,articleId);
 [s,d]=await bridge(x,{action:'complete_creator_publication',submission_id:id,article_id:articleId,studio_draft_id:'123e4567-e89b-12d3-a456-426614174000'});assert.equal(s,200);assert.equal(d.already_published,true);
 [s,d]=await bridge(x,{action:'complete_creator_publication',submission_id:id,article_id:articleId,studio_draft_id:'123e4567-e89b-12d3-a456-426614174999'});assert.equal(s,409);
 x.db.prepare("INSERT INTO page_views(route,content_id,referrer_host,visitor_hash,created_at) VALUES('article',?,'example.com','visitor-hash',?)").run(articleId,nowS());
 await withQuizAuth(quizUser,async()=>{[s,d]=await x.call('GET','/api/creator/analytics',undefined,quizAuth);assert.equal(s,200);assert.equal(d.articles,1);assert.equal(d.views_total,1);assert.equal(d.views_7d,1)});
});

test('community editorial migration is additive and repeatable',()=>{
 const db=new DatabaseSync(':memory:');db.exec(fs.readFileSync(root+'tests/fixtures/original-schema.sql','utf8'));
 const migration=fs.readFileSync(root+'worker/community-editorial-migration.sql','utf8');db.exec(migration);db.exec(migration);
 const names=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x=>x.name);
 for(const name of ['community_debates','community_debate_posts','community_debate_replies','community_debate_votes','community_reports','community_tier_lists','community_tier_list_items','community_tier_list_votes','detective_daily_cases','detective_daily_scores','anime_character_relationships','manga_episode_mappings','manga_scene_differences','anime_franchise_timelines','anime_timeline_entries','reader_graph_paths','creator_submissions','creator_article_owners'])assert.ok(names.includes(name),name);
 assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
 const pathColumns=db.prepare('PRAGMA table_info(reader_graph_paths)').all().map(x=>x.name);assert.ok(pathColumns.includes('spoiler_level'),'saved graph paths persist spoiler scope');
});
