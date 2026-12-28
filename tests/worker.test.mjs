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
  const env={ADMIN_KEY:'legacy-admin-key',STUDIO_BRIDGE_SECRET:'bridge-test-secret',DB:{prepare,async batch(list){db.exec('BEGIN');try{const r=list.map(q=>q._run());db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}},...extra};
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
  assert.deepEqual(x.db.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('existing-D1 migrations preserve legacy data, add required bridge tables and keep repeatable parts repeatable',()=>{
  const db=new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(root+'tests/fixtures/original-schema.sql','utf8'));
  db.exec("UPDATE poll SET votes=10 WHERE rowid=1; UPDATE poll SET votes=5 WHERE rowid=2; UPDATE poll SET votes=3 WHERE rowid=3");
  const features=fs.readFileSync(root+'worker/studio-features-migration.sql','utf8');
  const idem=fs.readFileSync(root+'worker/studio-publication-idempotency-migration.sql','utf8');
  db.exec(features);db.exec(features);db.exec(idem);
  const legacy=db.prepare("SELECT label,votes FROM poll_options WHERE poll_id=(SELECT id FROM polls WHERE category='Legacy' ORDER BY id LIMIT 1) ORDER BY votes DESC").all();
  assert.deepEqual(legacy.map(x=>x.votes),[10,5,3],
    'the migration preserves the original poll vote counts in the archived poll');
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(x=>x.name);
  for(const name of ['studio_nonces','site_rev','polls','poll_options','poll_votes','community_integrations'])assert.ok(tables.includes(name),name+' exists');
  assert.ok(db.prepare('PRAGMA table_info(articles)').all().some(x=>x.name==='studio_draft_id'));
  const hitPlan=db.prepare('EXPLAIN QUERY PLAN SELECT count(*) FROM hits WHERE t>?').all(nowS()-3600).map(x=>x.detail).join(' ');
  const cleanupPlan=db.prepare('EXPLAIN QUERY PLAN DELETE FROM hits WHERE t<?').all(nowS()-3600).map(x=>x.detail).join(' ');
  assert.match(hitPlan,/hits_by_time/,'recent-hit analytics should use the timestamp index');
  assert.match(cleanupPlan,/hits_by_time/,'age-based hit cleanup should use the timestamp index');
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
});

test('public reads work while direct public article writes remain disabled',async()=>{
  const x=make();let [s,rows]=await x.call('GET','/api/articles');
  assert.equal(s,200);assert.equal(rows.length,1);
  [s]=await x.call('POST','/api/articles',{title:'Direct write',body:'No'} ,{'x-admin-key':'legacy-admin-key'});assert.equal(s,403);
  [s]=await x.call('DELETE','/api/articles/1',undefined,{'x-admin-key':'legacy-admin-key'});assert.equal(s,403);
  [s]=await x.call('GET','/api/articles/1');assert.equal(s,200);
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

test('rate limits comments and keeps CORS restricted to configured origins',async()=>{
  const x=make({ALLOWED_ORIGINS:'https://site.example'});
  let s,h;
  [s,,h]=await x.call('OPTIONS','/api/articles');assert.equal(s,204);assert.equal(h.get('access-control-allow-origin'),'https://site.example');
  const ip='203.0.113.5';
  const calls=await Promise.all(Array.from({length:10},(_,i)=>x.call('POST','/api/articles/1/comments',{name:'Reader',text:'Comment '+i},{'CF-Connecting-IP':ip})));
  assert.equal(calls.filter(r=>r[0]===200).length,5);
  assert.equal(calls.filter(r=>r[0]===429).length,5);
});

test('old bridge requests without a configured secret fail closed',async()=>{
  const x=make({STUDIO_BRIDGE_SECRET:''});const [s]=await bridge(x,{action:'overview'});assert.equal(s,401);
});
