// marimoblog API on Cloudflare Workers + D1.
// Public pages are static files; this Worker only handles writes, optional live comments, the build export and an AniList fallback.
const LIM={comment:4096,article:60000,vote:1024,gql:20000};
function cors(req,env){
  const list=String(env.ALLOWED_ORIGINS||'*').split(',').map(s=>s.trim()).filter(Boolean),o=req.headers.get('Origin');
  const allow=list.includes('*')?'*':(o&&list.includes(o)?o:list[0]||'*');
  const h={'Access-Control-Allow-Origin':allow,'Access-Control-Allow-Methods':'GET,POST,DELETE,OPTIONS','Access-Control-Allow-Headers':'Content-Type,Authorization','Access-Control-Max-Age':'86400','X-Content-Type-Options':'nosniff'};
  if(allow!=='*')h.Vary='Origin';
  return h;
}
const hex=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].slice(0,10).map(x=>x.toString(16).padStart(2,'0')).join('');
const now=()=>Math.floor(Date.now()/1000);
async function body(req,max){ // null = too big; enforce a streamed UTF-8 byte cap
  const declared=Number(req.headers.get('content-length')||0);
  if(Number.isFinite(declared)&&declared>max)return null;
  if(!req.body)return {};
  const reader=req.body.getReader(),chunks=[];let size=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>max){await reader.cancel();return null}
      chunks.push(value);
    }
  }catch(e){try{await reader.cancel()}catch{};throw e}
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
  let raw;try{raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch(e){return {}}
  try{const d=JSON.parse(raw);return d&&typeof d==='object'?d:{}}catch(e){return {}}
}
const same=async(a,k)=>{const [x,y]=await Promise.all([digest(String(a||'')),digest(String(k||''))]);let d=0;for(let i=0;i<x.length;i++)d|=x.charCodeAt(i)^y.charCodeAt(i);return d===0};
// One atomic statement: records the hit only while the visitor is under the limit, so concurrent requests cannot slip past it.
// CF-Connecting-IP is set by Cloudflare and cannot be faked by visitors. Returns true when the visitor is over the limit.
async function hit(env,req,what,max,secs){
  const ip=await hex((req.headers.get('CF-Connecting-IP')||'?')+'|nx'),t=now();
  const r=await env.DB.prepare('insert into hits(ip,what,t) select ?1,?2,?3 where (select count(*) from hits where ip=?1 and what=?2 and t>?4)<?5').bind(ip,what,t,t-secs,max).run();
  if(Math.random()<0.02)await env.DB.prepare('delete from hits where t<?').bind(t-3600).run();
  return !r.meta.changes;
}
const pollOptions = async (env, id) => (await env.DB.prepare('SELECT id,label,image_url,votes FROM poll_options WHERE poll_id=? ORDER BY id').bind(id).all()).results;
async function pollsWithOptions(env, rows) {
  if (!rows.length) return [];
  const ids=JSON.stringify(rows.map(p=>p.id));
  const options=(await env.DB.prepare('SELECT id,poll_id,label,image_url,votes FROM poll_options WHERE poll_id IN (SELECT value FROM json_each(?1)) ORDER BY poll_id,id').bind(ids).all()).results;
  const grouped=new Map();
  for(const option of options){const list=grouped.get(option.poll_id)||[];list.push({id:option.id,label:option.label,image_url:option.image_url,votes:option.votes});grouped.set(option.poll_id,list);}
  return rows.map(p=>({...p,options:grouped.get(p.id)||[]}));
}
async function activePoll(env) {
  const t=now();
  const p=await env.DB.prepare("SELECT * FROM polls WHERE starts_at<=? AND ends_at>? AND status NOT IN ('draft','closed','archived') ORDER BY starts_at DESC,id DESC LIMIT 1").bind(t,t).first();
  if(!p) return null;
  return {id:p.id,title:p.title,category:p.category,starts_at:p.starts_at,ends_at:p.ends_at,status:t<p.starts_at?'scheduled':(t>=p.ends_at?'closed':'active'),options:await pollOptions(env,p.id)};
}
async function publicPollHistory(env) {
  const rows=(await env.DB.prepare("SELECT * FROM polls WHERE ends_at<=? OR status IN ('closed','archived') ORDER BY starts_at DESC,id DESC LIMIT 30").bind(now()).all()).results;
  const enriched=await pollsWithOptions(env,rows);
  return enriched.map(p=>({...p,status:p.status==='archived'?'archived':'closed'}));
}
function validImageUrl(value){const s=String(value||'').trim();if(!s)return false;try{const u=new URL(s);return u.protocol==='https:'&&s.length<=2048}catch{return false}}
function validPollData(d){
  const title=String(d.title||'').trim().slice(0,120),category=String(d.category||'').trim().slice(0,80);
  const starts=Number(d.starts_at),ends=Number(d.ends_at),options=Array.isArray(d.options)?d.options:[];
  if(!title||!category||!Number.isInteger(starts)||!Number.isInteger(ends)||starts<1||ends<=starts||options.length<2||options.length>12)return null;
  const clean=options.map(o=>({label:String(o.label||'').trim().slice(0,120),image_url:String(o.image_url||'').trim()}));
  if(clean.some(o=>!o.label||!validImageUrl(o.image_url))||new Set(clean.map(o=>o.label.toLowerCase())).size!==clean.length)return null;
  return {title,category,starts,ends,options:clean};
}
// Content revision counter. Studio bumps it on every article edit/delete and comment delete so the
// 15-minute site build (which skips work when this fingerprint is unchanged) notices those changes.
const bumpRev=async env=>{try{await env.DB.prepare('UPDATE site_rev SET n=n+1 WHERE id=1').run()}catch(e){console.error('site_rev bump failed (run the public D1 migration):',e&&e.message)}};
async function fingerprint(env){
  const base="(select coalesce(max(id),0) from comments)||'.'||(select coalesce(max(id),0) from articles)||'.'||(select count(*) from articles)||'.'||(select coalesce(sum(votes),0) from poll_options)||'.'||(select count(*) from comments)";
  const active="coalesce((select id from polls where starts_at<=? and ends_at>? and status NOT IN ('draft','closed','archived') order by starts_at desc,id desc limit 1),0)";
  const t=now();
  try{return(await env.DB.prepare("select "+base+"||'.'||coalesce((select n from site_rev where id=1),0)||'.'||"+active+" fp").bind(t,t).first()).fp}
  catch(e){return(await env.DB.prepare("select "+base+"||'.'||"+active+" fp").bind(t,t).first()).fp} // site_rev missing: migration not applied yet
}

const QUIZ_AUTH_URL='https://lelnrcrupapkznrqbxqe.supabase.co';
const QUIZ_AUTH_KEY='sb_publishable_ONtoewcNW9ljUExuyhMirg_Ii4BStwJ';
async function quizAuthUser(req){
  const header=req.headers.get('Authorization')||'',token=header.startsWith('Bearer ')?header.slice(7).trim():'';
  if(!token||token.length>4096)return null;
  try{
    const response=await fetch(QUIZ_AUTH_URL+'/auth/v1/user',{headers:{apikey:QUIZ_AUTH_KEY,Authorization:'Bearer '+token,Accept:'application/json'},signal:AbortSignal.timeout(5000)});
    if(!response.ok)return null;
    const user=await response.json();
    return user&&typeof user.id==='string'&&user.id.length<=80?user:null;
  }catch{return null}
}
function istDayKey(timestamp=Date.now()){
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(timestamp));
  const v=Object.fromEntries(parts.map(p=>[p.type,p.value]));
  return v.year+'-'+v.month+'-'+v.day;
}
function shiftDay(day,offset){
  const d=new Date(day+'T00:00:00+05:30');d.setUTCDate(d.getUTCDate()+offset);
  return d.toISOString().slice(0,10);
}
function shuffleQuiz(items){
  const a=items.slice();
  for(let i=a.length-1;i>0;i--){const r=new Uint32Array(1);crypto.getRandomValues(r);const j=r[0]%(i+1);[a[i],a[j]]=[a[j],a[i]]}
  return a;
}
function quizAvatar(value){
  try{const u=new URL(String(value||''));return u.protocol==='https:'&&u.hostname.endsWith('.myanimelist.net')?u.href.slice(0,2048):''}catch{return ''}
}
async function ensureQuizProfile(env,user){
  const meta=user.user_metadata||{};
  const name=String(meta.display_name||'Anime fan').trim().replace(/[<>]/g,'').slice(0,60)||'Anime fan';
  const avatarName=String(meta.avatar_character_name||'').trim().slice(0,100);
  const avatarUrl=quizAvatar(meta.avatar_character_url);
  await env.DB.prepare(`INSERT INTO quiz_profiles(user_id,display_name,avatar_character_name,avatar_character_url,updated_at)
    VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name,
    avatar_character_name=excluded.avatar_character_name,avatar_character_url=excluded.avatar_character_url,updated_at=excluded.updated_at`)
    .bind(user.id,name,avatarName,avatarUrl,now()).run();
}
async function quizQuestionRows(env,ids,orders,includeAnswers=false,answers=[]){
  if(!ids.length)return [];
  const rows=(await env.DB.prepare('SELECT id,prompt,options_json,answer_index,explanation,category,difficulty FROM quiz_questions WHERE id IN (SELECT value FROM json_each(?)) AND is_published=1').bind(JSON.stringify(ids)).all()).results;
  const byId=new Map(rows.map(q=>[q.id,q]));
  return ids.map((id,i)=>{
    const q=byId.get(id);if(!q)return null;
    const order=orders[i]||q.options_json.map((_,n)=>n),opts=JSON.parse(q.options_json);
    const item={id:q.id,prompt:q.prompt,options:order.map(n=>opts[n]),category:q.category,difficulty:q.difficulty};
    if(includeAnswers){item.answer_index=order.indexOf(q.answer_index);item.explanation=q.explanation;if(answers[i])item.choice_index=order.indexOf(answers[i].choice_index)}
    return item;
  }).filter(Boolean);
}
async function quizDailySession(env,user){
  const day=istDayKey(),existing=await env.DB.prepare('SELECT * FROM quiz_daily_sessions WHERE user_id=? AND day_key=?').bind(user.id,day).first();
  if(existing){
    const ids=JSON.parse(existing.question_ids),orders=JSON.parse(existing.option_orders_json);
    const answers=(await env.DB.prepare('SELECT question_id,choice_index,is_correct FROM quiz_answers WHERE session_id=? ORDER BY answered_at,question_id').bind(existing.session_id).all()).results;
    const orderedAnswers=ids.map(id=>answers.find(a=>a.question_id===id)||null);
    const profile=await env.DB.prepare('SELECT current_streak,longest_streak,total_points,leaderboard_opt_in,last_played_day FROM quiz_profiles WHERE user_id=?').bind(user.id).first();
    if(profile&&profile.last_played_day!==day&&profile.last_played_day!==shiftDay(day,-1))profile.current_streak=0;
    return {session_id:existing.session_id,day_key:day,completed:!!existing.completed_at,answered_count:existing.answered_count,correct_count:existing.correct_count,points:existing.points,profile,questions:await quizQuestionRows(env,ids,orders,!!existing.completed_at,orderedAnswers)};
  }
  const recent=(await env.DB.prepare('SELECT question_ids FROM quiz_daily_sessions WHERE user_id=? AND day_key>=? ORDER BY day_key DESC LIMIT 7').bind(user.id,shiftDay(day,-6)).all()).results;
  const used=new Set();for(const row of recent){try{JSON.parse(row.question_ids).forEach(id=>used.add(id))}catch{}}
  const bank=(await env.DB.prepare('SELECT id,options_json FROM quiz_questions WHERE is_published=1 ORDER BY id DESC LIMIT 500').all()).results;
  if(bank.length<5)throw new Error('QUIZ_BANK_NOT_READY');
  const fresh=shuffleQuiz(bank.filter(q=>!used.has(q.id))),chosen=(fresh.length>=5?fresh:shuffleQuiz(bank)).slice(0,5);
  const ids=chosen.map(q=>q.id),orders=chosen.map(q=>shuffleQuiz(JSON.parse(q.options_json).map((_,i)=>i)));
  const sessionId=crypto.randomUUID();
  const created=await env.DB.prepare('INSERT OR IGNORE INTO quiz_daily_sessions(session_id,user_id,day_key,question_ids,option_orders_json,started_at,answered_count,correct_count,points) VALUES(?,?,?,?,?,?,0,0,0)')
    .bind(sessionId,user.id,day,JSON.stringify(ids),JSON.stringify(orders),now()).run();
  if(!created.meta.changes)return await quizDailySession(env,user);
  const profile=await env.DB.prepare('SELECT current_streak,longest_streak,total_points,leaderboard_opt_in,last_played_day FROM quiz_profiles WHERE user_id=?').bind(user.id).first();
  if(profile&&profile.last_played_day!==day&&profile.last_played_day!==shiftDay(day,-1))profile.current_streak=0;
  return {session_id:sessionId,day_key:day,completed:false,answered_count:0,correct_count:0,points:0,profile,questions:await quizQuestionRows(env,ids,orders)};
}
async function quizComplete(env,user,session,day,correctCount){
  const points=correctCount*100+(correctCount===5?100:0)+50;
  const profile=await env.DB.prepare('SELECT current_streak,longest_streak,last_played_day FROM quiz_profiles WHERE user_id=?').bind(user.id).first();
  const streak=profile?.last_played_day===day?Number(profile.current_streak||1):(profile?.last_played_day===shiftDay(day,-1)?Number(profile.current_streak||0)+1:1);
  const longest=Math.max(streak,Number(profile?.longest_streak||0));
  await env.DB.prepare('UPDATE quiz_profiles SET total_points=total_points+?,current_streak=?,longest_streak=?,last_played_day=?,updated_at=? WHERE user_id=?').bind(points,streak,longest,day,now(),user.id).run();
  return {points,streak,longest_streak:longest};
}
async function quizLeaderboard(env,period){
  const day=istDayKey();
  if(period==='week'){
    const since=shiftDay(day,-6);
    return (await env.DB.prepare(`SELECT p.display_name,p.avatar_character_name,p.avatar_character_url,
      CASE WHEN p.last_played_day IN (?,?) THEN p.current_streak ELSE 0 END current_streak,
      SUM(s.points) points FROM quiz_profiles p JOIN quiz_daily_sessions s ON s.user_id=p.user_id
      WHERE p.leaderboard_opt_in=1 AND s.completed_at IS NOT NULL AND s.day_key>=?
      GROUP BY p.user_id ORDER BY points DESC,current_streak DESC,p.display_name COLLATE NOCASE LIMIT 25`).bind(day,shiftDay(day,-1),since).all()).results;
  }
  return (await env.DB.prepare(`SELECT display_name,avatar_character_name,avatar_character_url,
    CASE WHEN last_played_day IN (?,?) THEN current_streak ELSE 0 END current_streak,total_points points
    FROM quiz_profiles WHERE leaderboard_opt_in=1 ORDER BY total_points DESC,current_streak DESC,display_name COLLATE NOCASE LIMIT 25`).bind(day,shiftDay(day,-1)).all()).results;
}

const intOrNull=v=>{if(v==null||v==='')return null;const n=Number(v);return Number.isInteger(n)&&n>0&&n<2e9?n:NaN};
const enc=new TextEncoder();
const digest=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',typeof value==='string'?enc.encode(value):value))].map(x=>x.toString(16).padStart(2,'0')).join('');
const hmacHex=async(secret,value)=>{const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return [...new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(value)))].map(x=>x.toString(16).padStart(2,'0')).join('')};
async function limitedText(req,max){
  const length=Number(req.headers.get('content-length')||0);if(length>max)return null;
  if(!req.body)return '';
  const reader=req.body.getReader(),chunks=[];let total=0;
  while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();return null}chunks.push(value)}
  const joined=new Uint8Array(total);let offset=0;for(const chunk of chunks){joined.set(chunk,offset);offset+=chunk.byteLength}
  return new TextDecoder().decode(joined);
}
async function verifyStudio(req,env,raw,path){
  if(!env.STUDIO_BRIDGE_SECRET)return false;
  const ts=Number(req.headers.get('X-Studio-Timestamp')||0),nonce=req.headers.get('X-Studio-Nonce')||'',sig=req.headers.get('X-Studio-Signature')||'';
  if(!Number.isInteger(ts)||Math.abs(now()-ts)>300||!/^[A-Za-z0-9_-]{20,24}$/.test(nonce)||!/^[a-f0-9]{64}$/.test(sig))return false;
  const key=await crypto.subtle.importKey('raw',enc.encode(env.STUDIO_BRIDGE_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const bodyHash=await digest(raw),message=`${ts}.${nonce}.POST.${path}.${bodyHash}`;
  const expected=[...new Uint8Array(await crypto.subtle.sign('HMAC',key,enc.encode(message)))].map(x=>x.toString(16).padStart(2,'0')).join('');
  if(!await same(sig,expected))return false;
  const nonceHash=await digest(nonce);
  try{await env.DB.prepare('INSERT INTO studio_nonces(nonce_hash,created_at) VALUES(?,?)').bind(nonceHash,now()).run()}catch{return false}
  if(Math.random()<0.02)await env.DB.prepare('DELETE FROM studio_nonces WHERE created_at<?').bind(now()-600).run();
  return true;
}
async function studioBridge(req,env){
  if(await hit(env,req,'studio_bridge',60,60))return new Response(JSON.stringify({error:'rate limited'}),{status:429});
  const raw=await limitedText(req,LIM.article*4+4096);if(raw===null)return new Response(JSON.stringify({error:'payload too large'}),{status:413});
  if(!await verifyStudio(req,env,raw,'/api/studio/bridge'))return new Response(JSON.stringify({error:'unauthorized'}),{status:401});
  let d;try{d=JSON.parse(raw)}catch{return new Response(JSON.stringify({error:'invalid json'}),{status:400})}
  const out=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
  try{
    if(d.action==='upsert_detective_case'){
      const day=String(d.day_key||''),title=String(d.title||'').trim(),prompt=String(d.prompt||'').trim(),answer=String(d.answer||'').trim().toLocaleLowerCase('en-US');
      const clues=Array.isArray(d.clues)?d.clues:[],hints=Array.isArray(d.hints)?d.hints:[];
      const source=String(d.source_url||'').trim(),explanation=String(d.explanation||'').trim();
      let url;try{url=new URL(source)}catch{return out({error:'source_url must be an absolute HTTPS URL'},400)}
      if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!title||title.length>120||prompt.length<10||prompt.length>1200||answer.length<2||answer.length>120||clues.length<2||clues.length>8||clues.some(x=>typeof x!=='string'||!x.trim()||x.length>500)||hints.length<1||hints.length>3||hints.some(x=>typeof x!=='string'||!x.trim()||x.length>500)||!['https:'].includes(url.protocol)||explanation.length>1200)return out({error:'invalid Detective case fields'},400);
      const digest=await hex(answer);
      await env.DB.prepare("INSERT INTO detective_daily_cases(day_key,title,prompt,clues_json,hints_json,answer_hash,explanation,source_url,status,created_at) VALUES(?,?,?,?,?,?,?,?, 'PUBLISHED', ?) ON CONFLICT(day_key) DO UPDATE SET title=excluded.title,prompt=excluded.prompt,clues_json=excluded.clues_json,hints_json=excluded.hints_json,answer_hash=excluded.answer_hash,explanation=excluded.explanation,source_url=excluded.source_url,status='PUBLISHED'").bind(day,title,prompt,JSON.stringify(clues),JSON.stringify(hints),digest,explanation,url.href,now()).run();
      return out({ok:true,day_key:day});
    }
    if(d.action==='moderate_ugc'){
      const type=String(d.content_type||''),id=Number(d.content_id),status=String(d.status||'');
      if(!Number.isSafeInteger(id)||id<1)return out({error:'valid content_id required'},400);
      let result;
      if(type==='DEBATE'&&['PUBLISHED','REJECTED','HIDDEN'].includes(status))result=await env.DB.prepare('UPDATE reader_debates SET status=?,updated_at=? WHERE id=?').bind(status,now(),id).run();
      else if(type==='DEBATE_REPLY'&&['PUBLISHED','HIDDEN'].includes(status))result=await env.DB.prepare('UPDATE reader_debate_replies SET status=? WHERE id=?').bind(status,id).run();
      else if(type==='TIER_LIST'&&['PUBLISHED','REJECTED','HIDDEN'].includes(status))result=await env.DB.prepare('UPDATE reader_tier_lists SET status=?,updated_at=? WHERE id=?').bind(status,now(),id).run();
      else if(type==='REPORT'&&['REVIEWING','ACTIONED','DISMISSED'].includes(status))result=await env.DB.prepare('UPDATE reader_ugc_reports SET status=? WHERE id=?').bind(status,id).run();
      else return out({error:'invalid moderation action'},400);
      return out({ok:true,updated:Number(result.meta?.changes||0)});
    }
    if(d.action==='create_story_edge'){
      const media=Number(d.source_media_id),from=Number(d.from_character_id),to=Number(d.to_character_id),relation=String(d.relation||''),evidence=String(d.evidence||'').trim(),sourceTitle=String(d.source_title||'').trim(),sourceUrl=String(d.source_url||'').trim(),confidence=Number(d.confidence),spoiler=String(d.spoiler_level||'NONE'),scope=String(d.spoiler_scope||'').trim();
      let url;try{url=new URL(sourceUrl)}catch{return out({error:'source_url must be absolute HTTPS'},400)}
      if(![media,from,to].every(x=>Number.isSafeInteger(x)&&x>0)||from===to||!['FAMILY','FRIEND','RIVAL','ROMANCE','MENTOR','ALLY','ANTAGONIST','OTHER'].includes(relation)||evidence.length<20||evidence.length>1200||sourceTitle.length<3||sourceTitle.length>180||url.protocol!=='https:'||!Number.isFinite(confidence)||confidence<0||confidence>1||!['NONE','SEASON','SERIES'].includes(spoiler)||scope.length>120)return out({error:'invalid story relationship evidence'},400);
      const r=await env.DB.prepare("INSERT OR IGNORE INTO anime_story_edges(source_media_id,from_character_id,to_character_id,relation,evidence,source_title,source_url,confidence,spoiler_level,spoiler_scope,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,'PENDING',?)").bind(media,from,to,relation,evidence,sourceTitle,url.href,confidence,spoiler,scope,now()).run();
      return out({ok:true,id:Number(r.meta.last_row_id||0),status:'PENDING'});
    }
    if(d.action==='create_manga_mapping'){
      const manga=Number(d.manga_id),anime=Number(d.anime_id),cs=Number(d.chapter_start),ce=Number(d.chapter_end),es=Number(d.episode_start),ee=Number(d.episode_end),type=String(d.mapping_type||''),evidence=String(d.evidence||'').trim(),sourceTitle=String(d.source_title||'').trim(),sourceUrl=String(d.source_url||'').trim(),confidence=Number(d.confidence),spoiler=String(d.spoiler_level||'NONE');
      let url;try{url=new URL(sourceUrl)}catch{return out({error:'source_url must be absolute HTTPS'},400)}
      if(![manga,anime,cs,ce,es,ee].every(x=>Number.isSafeInteger(x)&&x>0)||ce<cs||ee<es||!['ADAPTS','PARTIAL','OMITS','CHANGES'].includes(type)||evidence.length<20||evidence.length>1200||sourceTitle.length<3||sourceTitle.length>180||url.protocol!=='https:'||!Number.isFinite(confidence)||confidence<0||confidence>1||!['NONE','SEASON','SERIES'].includes(spoiler))return out({error:'invalid manga-to-anime mapping evidence'},400);
      const r=await env.DB.prepare("INSERT OR IGNORE INTO manga_episode_mappings(manga_id,anime_id,chapter_start,chapter_end,episode_start,episode_end,mapping_type,evidence,source_title,source_url,confidence,spoiler_level,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'PENDING',?)").bind(manga,anime,cs,ce,es,ee,type,evidence,sourceTitle,url.href,confidence,spoiler,now()).run();
      return out({ok:true,id:Number(r.meta.last_row_id||0),status:'PENDING'});
    }
    if(d.action==='create_timeline_entry'){
      const franchise=String(d.franchise_key||'').trim(),media=Number(d.media_id),title=String(d.media_title||'').trim(),order=String(d.order_type||''),position=Number(d.position),notes=String(d.notes||'').trim(),sourceTitle=String(d.source_title||'').trim(),sourceUrl=String(d.source_url||'').trim(),spoiler=String(d.spoiler_level||'NONE');
      let url;try{url=new URL(sourceUrl)}catch{return out({error:'source_url must be absolute HTTPS'},400)}
      if(franchise.length<2||franchise.length>100||!Number.isSafeInteger(media)||media<1||!title||title.length>180||!['RELEASE','CHRONOLOGICAL','WATCH_ORDER'].includes(order)||!Number.isSafeInteger(position)||position<1||notes.length>1000||sourceTitle.length<3||sourceTitle.length>180||url.protocol!=='https:'||!['NONE','SEASON','SERIES'].includes(spoiler))return out({error:'invalid timeline entry evidence'},400);
      const r=await env.DB.prepare("INSERT OR IGNORE INTO anime_timeline_entries(franchise_key,media_id,media_title,order_type,position,notes,source_title,source_url,spoiler_level,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,'PENDING',?)").bind(franchise,media,title,order,position,notes,sourceTitle,url.href,spoiler,now()).run();
      return out({ok:true,id:Number(r.meta.last_row_id||0),status:'PENDING'});
    }
    if(d.action==='publish_discovery_record'){
      const type=String(d.record_type||''),id=Number(d.id),status=String(d.status||'PUBLISHED');
      if(!Number.isSafeInteger(id)||id<1||!['PUBLISHED','REJECTED'].includes(status))return out({error:'invalid record publication fields'},400);
      const table=type==='STORY_EDGE'?'anime_story_edges':type==='MANGA_MAPPING'?'manga_episode_mappings':type==='TIMELINE'?'anime_timeline_entries':'';
      if(!table)return out({error:'invalid discovery record type'},400);
      const result=await env.DB.prepare('UPDATE '+table+' SET status=? WHERE id=?').bind(status,id).run();
      return out({ok:true,updated:Number(result.meta?.changes||0)});
    }
    if(d.action==='upsert_detective_case'){
      const day=String(d.day_key||''),title=String(d.title||'').trim(),prompt=String(d.prompt||'').trim(),answer=String(d.answer||'').trim().toLocaleLowerCase('en-US');
      const clues=Array.isArray(d.clues)?d.clues:[],hints=Array.isArray(d.hints)?d.hints:[];
      const source=String(d.source_url||'').trim(),explanation=String(d.explanation||'').trim();
      let url;try{url=new URL(source)}catch{return out({error:'source_url must be an absolute HTTPS URL'},400)}
      if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!title||title.length>120||prompt.length<10||prompt.length>1200||answer.length<2||answer.length>120||clues.length<2||clues.length>8||clues.some(x=>typeof x!=='string'||!x.trim()||x.length>500)||hints.length<1||hints.length>3||hints.some(x=>typeof x!=='string'||!x.trim()||x.length>500)||!['https:'].includes(url.protocol)||explanation.length>1200)return out({error:'invalid Detective case fields'},400);
      const digest=await hex(answer);
      await env.DB.prepare("INSERT INTO detective_daily_cases(day_key,title,prompt,clues_json,hints_json,answer_hash,explanation,source_url,status,created_at) VALUES(?,?,?,?,?,?,?,?, 'PUBLISHED', ?) ON CONFLICT(day_key) DO UPDATE SET title=excluded.title,prompt=excluded.prompt,clues_json=excluded.clues_json,hints_json=excluded.hints_json,answer_hash=excluded.answer_hash,explanation=excluded.explanation,source_url=excluded.source_url,status='PUBLISHED'").bind(day,title,prompt,JSON.stringify(clues),JSON.stringify(hints),digest,explanation,url.href,now()).run();
      return out({ok:true,day_key:day});
    }
    if(d.action==='moderate_ugc'){
      const type=String(d.content_type||''),id=Number(d.content_id),status=String(d.status||'');
      if(!Number.isSafeInteger(id)||id<1)return out({error:'valid content_id required'},400);
      let result;
      if(type==='DEBATE'&&['PUBLISHED','REJECTED','HIDDEN'].includes(status))result=await env.DB.prepare('UPDATE reader_debates SET status=?,updated_at=? WHERE id=?').bind(status,now(),id).run();
      else if(type==='DEBATE_REPLY'&&['PUBLISHED','HIDDEN'].includes(status))result=await env.DB.prepare('UPDATE reader_debate_replies SET status=? WHERE id=?').bind(status,id).run();
      else if(type==='TIER_LIST'&&['PUBLISHED','REJECTED','HIDDEN'].includes(status))result=await env.DB.prepare('UPDATE reader_tier_lists SET status=?,updated_at=? WHERE id=?').bind(status,now(),id).run();
      else if(type==='REPORT'&&['REVIEWING','ACTIONED','DISMISSED'].includes(status))result=await env.DB.prepare('UPDATE reader_ugc_reports SET status=? WHERE id=?').bind(status,id).run();
      else return out({error:'invalid moderation action'},400);
      return out({ok:true,updated:Number(result.meta?.changes||0)});
    }
    if(d.action==='publish_discovery_record'){
      const type=String(d.record_type||''),id=Number(d.id),status=String(d.status||'PUBLISHED');
      if(!Number.isSafeInteger(id)||id<1||!['PUBLISHED','REJECTED'].includes(status))return out({error:'invalid record publication fields'},400);
      const table=type==='STORY_EDGE'?'anime_story_edges':type==='MANGA_MAPPING'?'manga_episode_mappings':type==='TIMELINE'?'anime_timeline_entries':'';
      if(!table)return out({error:'invalid discovery record type'},400);
      const result=await env.DB.prepare('UPDATE '+table+' SET status=? WHERE id=?').bind(status,id).run();
      return out({ok:true,updated:Number(result.meta?.changes||0)});
    }
    if(d.action==='list_creator_submissions'){
      const rows=(await env.DB.prepare("SELECT id,user_id,kind,title,anime_id,status,studio_draft_id,public_article_id,created_at,updated_at FROM creator_submissions WHERE status IN ('SUBMITTED','IN_REVIEW','APPROVED') ORDER BY created_at ASC LIMIT 100").all()).results;
      return out({submissions:rows});
    }
    if(d.action==='get_creator_submission'){
      const id=Number(d.id);if(!Number.isSafeInteger(id)||id<1)return out({error:'valid submission id required'},400);
      const row=await env.DB.prepare('SELECT id,user_id,kind,title,body,anime_id,status,studio_draft_id,public_article_id,created_at,updated_at FROM creator_submissions WHERE id=?').bind(id).first();
      return row?out({submission:row}):out({error:'submission not found'},404);
    }
    if(d.action==='update_creator_submission'){
      const id=Number(d.id),status=String(d.status||''),draft=typeof d.studio_draft_id==='string'?d.studio_draft_id:null,article=d.public_article_id==null?null:Number(d.public_article_id);
      if(!Number.isSafeInteger(id)||id<1||!['IN_REVIEW','APPROVED','REJECTED','PUBLISHED'].includes(status)||(article!==null&&(!Number.isSafeInteger(article)||article<1)))return out({error:'invalid creator submission update'},400);
      const r=await env.DB.prepare('UPDATE creator_submissions SET status=?,studio_draft_id=COALESCE(?,studio_draft_id),public_article_id=COALESCE(?,public_article_id),updated_at=? WHERE id=?').bind(status,draft,article,now(),id).run();
      return out({ok:true,updated:Number(r.meta?.changes||0)});
    }
    if(d.action==='set_entitlement'){
      const userId=typeof d.user_id==='string'?d.user_id.trim():'';
      const entitlement=String(d.entitlement||''),status=String(d.status||''),source=String(d.source||'manual');
      const allowedEntitlements=new Set(['premium','creator_tools','verified_badge']);
      const allowedSources=new Set(['manual','complimentary','payment','creator_approval','identity_review']);
      const startsAt=d.starts_at===undefined?now():Number(d.starts_at);
      const expiresAt=d.expires_at===undefined||d.expires_at===null?null:Number(d.expires_at);
      if(!userId||userId.length>80||!allowedEntitlements.has(entitlement)||!['active','revoked'].includes(status)||!allowedSources.has(source)||!Number.isSafeInteger(startsAt)||(expiresAt!==null&&(!Number.isSafeInteger(expiresAt)||expiresAt<=startsAt)))return out({error:'invalid entitlement fields'},400);
      await env.DB.prepare('INSERT INTO reader_entitlements(user_id,entitlement,status,source,starts_at,expires_at,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id,entitlement) DO UPDATE SET status=excluded.status,source=excluded.source,starts_at=excluded.starts_at,expires_at=excluded.expires_at,updated_at=excluded.updated_at').bind(userId,entitlement,status,source,startsAt,expiresAt,now()).run();
      return out({ok:true,user_id:userId,entitlement,status});
    }
    if(d.action==='overview'){
      const [a,c]=await Promise.all([env.DB.prepare('SELECT count(*) n FROM articles').first(),env.DB.prepare('SELECT count(*) n FROM comments').first()]);
      return out({articles:a.n,comments:c.n});
    }
    if(d.action==='list_articles')return out({articles:(await env.DB.prepare('SELECT id,kind,title,anime_id,created,substr(body,1,160) excerpt,(SELECT count(*) FROM comments WHERE article_id=articles.id) comments FROM articles ORDER BY id DESC LIMIT 300').all()).results});
    if(d.action==='get_article'){const id=Number(d.id);if(!Number.isInteger(id)||id<1)return out({error:'invalid id'},400);const article=await env.DB.prepare('SELECT id,kind,title,body,anime_id,created FROM articles WHERE id=?').bind(id).first();return article?out(article):out({error:'not found'},404);}
    if(d.action==='list_comments')return out({comments:(await env.DB.prepare('SELECT c.id,c.article_id,c.name,c.text,c.created,a.title article_title FROM comments c LEFT JOIN articles a ON a.id=c.article_id ORDER BY c.id DESC LIMIT 500').all()).results});
    if(d.action==='list_poll')return out(await activePoll(env));
    if(d.action==='list_polls'){const rows=(await env.DB.prepare('SELECT * FROM polls ORDER BY starts_at DESC,id DESC LIMIT 100').all()).results;const enriched=await pollsWithOptions(env,rows);return out(enriched.map(p=>({...p,status:p.status==='archived'?'archived':p.status==='closed'?'closed':now()<p.starts_at?'scheduled':now()>=p.ends_at?'closed':'active'})));}
    if(d.action==='poll_history')return out(await publicPollHistory(env));
    if(d.action==='create_poll'||d.action==='update_poll'){
      const v=validPollData(d);if(!v)return out({error:'Provide a title, category, valid dates, 2–12 nominees and an HTTPS image URL for every nominee.'},400);
      if(v.ends<=now())return out({error:'The poll end date must be in the future.'},400);
      const overlap=await env.DB.prepare("SELECT id FROM polls WHERE status NOT IN ('draft','archived','closed') AND starts_at<? AND ends_at>? AND id!=? LIMIT 1").bind(v.ends,v.starts,Number(d.id)||0).first();
      if(overlap)return out({error:'This schedule overlaps another poll. Choose a different date range.'},409);
      if(d.action==='create_poll'){const r=await env.DB.prepare('INSERT INTO polls(title,category,starts_at,ends_at,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').bind(v.title,v.category,v.starts,v.ends,v.starts>now()?'scheduled':'active',now(),now()).run();const id=r.meta.last_row_id;await env.DB.batch(v.options.map(o=>env.DB.prepare('INSERT INTO poll_options(poll_id,label,image_url,votes) VALUES(?,?,?,0)').bind(id,o.label,o.image_url)));return out({ok:true,id},201);}
      const id=Number(d.id);const existing=await env.DB.prepare('SELECT id,status,starts_at FROM polls WHERE id=?').bind(id).first();if(!existing)return out({error:'Poll not found.'},404);if(existing.starts_at<=now()||['active','closed','archived'].includes(existing.status))return out({error:'This poll has already started or ended, so its nominees cannot be replaced (that would erase its votes). Close it and create a new poll.'},409);
      await env.DB.prepare('UPDATE polls SET title=?,category=?,starts_at=?,ends_at=?,status=?,updated_at=? WHERE id=?').bind(v.title,v.category,v.starts,v.ends,v.starts>now()?'scheduled':'active',now(),id).run();await env.DB.prepare('DELETE FROM poll_options WHERE poll_id=?').bind(id).run();await env.DB.batch(v.options.map(o=>env.DB.prepare('INSERT INTO poll_options(poll_id,label,image_url,votes) VALUES(?,?,?,0)').bind(id,o.label,o.image_url)));return out({ok:true,id});
    }
    if(d.action==='archive_poll'){const id=Number(d.id);if(!Number.isInteger(id)||id<1)return out({error:'invalid id'},400);await env.DB.prepare("UPDATE polls SET status='archived',updated_at=? WHERE id=?").bind(now(),id).run();return out({ok:true});}
    if(d.action==='close_poll'){const id=Number(d.id);if(!Number.isInteger(id)||id<1)return out({error:'invalid id'},400);await env.DB.prepare("UPDATE polls SET status='closed',ends_at=MIN(ends_at,?),updated_at=? WHERE id=?").bind(now(),now(),id).run();return out({ok:true});}
    if(d.action==='analytics'){
      const [hits,articles,comments,votes,views24,views7,views30,networks30,topPages,topReferrers]=await Promise.all([
        env.DB.prepare('SELECT count(*) n FROM hits WHERE t>?').bind(now()-3600).first(),
        env.DB.prepare('SELECT count(*) n FROM articles').first(),
        env.DB.prepare('SELECT count(*) n FROM comments').first(),
        env.DB.prepare('SELECT coalesce(sum(votes),0) n FROM poll_options').first(),
        env.DB.prepare('SELECT count(*) n FROM page_views WHERE created_at>?').bind(now()-86400).first(),
        env.DB.prepare('SELECT count(*) n FROM page_views WHERE created_at>?').bind(now()-7*86400).first(),
        env.DB.prepare('SELECT count(*) n FROM page_views WHERE created_at>?').bind(now()-30*86400).first(),
        env.DB.prepare('SELECT count(DISTINCT visitor_hash) n FROM page_views WHERE created_at>?').bind(now()-30*86400).first(),
        env.DB.prepare('SELECT route,content_id,count(*) views FROM page_views WHERE created_at>? GROUP BY route,content_id ORDER BY views DESC LIMIT 10').bind(now()-7*86400).all(),
        env.DB.prepare("SELECT referrer_host,count(*) views FROM page_views WHERE created_at>? AND referrer_host!='' GROUP BY referrer_host ORDER BY views DESC LIMIT 10").bind(now()-7*86400).all()
      ]);
      return out({tracked_events_1h:hits.n,articles:articles.n,comments:comments.n,votes:votes.n,
        page_views_24h:views24.n,page_views_7d:views7.n,page_views_30d:views30.n,
        distinct_network_hashes_30d:networks30.n,top_pages:topPages.results,top_referrers:topReferrers.results});
    }
    if(d.action==='upsert_article'){
      const title=String(d.title||'').trim().slice(0,200),bodyText=String(d.body||'').trim(),kind=String(d.kind||'News').trim().slice(0,30)||'News',aid=intOrNull(d.anime_id);
      if(!title||!bodyText||bodyText.length>LIM.article||aid!==aid)return out({error:'invalid article fields'},400);
      const draftId=String(d.draft_id||'');
      if(draftId&&!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(draftId))return out({error:'invalid draft_id'},400);
      const requestedId=d.id==null||d.id===''?null:Number(d.id);
      if(requestedId!==null&&(!Number.isInteger(requestedId)||requestedId<1))return out({error:'invalid article id'},400);
      if(draftId){
        const linked=await env.DB.prepare('SELECT id FROM articles WHERE studio_draft_id=?').bind(draftId).first();
        if(linked){
          if(requestedId&&Number(linked.id)!==requestedId)return out({error:'draft already maps to a different article'},409);
          await env.DB.prepare('UPDATE articles SET kind=?,title=?,body=?,anime_id=? WHERE id=?').bind(kind,title,bodyText,aid,linked.id).run();
          await bumpRev(env);return out({id:Number(linked.id)});
        }
      }
      if(requestedId){
        const exists=await env.DB.prepare('SELECT id,studio_draft_id FROM articles WHERE id=?').bind(requestedId).first();
        if(exists){
          if(draftId&&exists.studio_draft_id&&exists.studio_draft_id!==draftId)return out({error:'article is already linked to another Studio draft'},409);
          try{
            await env.DB.prepare('UPDATE articles SET kind=?,title=?,body=?,anime_id=?,studio_draft_id=COALESCE(studio_draft_id,?) WHERE id=?').bind(kind,title,bodyText,aid,draftId||null,requestedId).run();
          }catch(error){
            // Only handle the unique draft-key race. Do not mask unrelated D1
            // failures as a successful retry merely because a mapping exists.
            const message=String(error?.message||error);
            if(!/UNIQUE constraint failed:\s*articles\.studio_draft_id/i.test(message))throw error;
            if(draftId){
              const raced=await env.DB.prepare('SELECT id FROM articles WHERE studio_draft_id=?').bind(draftId).first();
              if(raced){
                if(Number(raced.id)!==requestedId)return out({error:'draft already maps to a different article'},409);
                return out({id:requestedId});
              }
            }
            throw error;
          }
          await bumpRev(env);return out({id:requestedId});
        }
      }
      if(draftId){
        const saved=await env.DB.prepare(`INSERT INTO articles(kind,title,body,anime_id,studio_draft_id) VALUES(?,?,?,?,?)
          ON CONFLICT(studio_draft_id) DO UPDATE SET kind=excluded.kind,title=excluded.title,body=excluded.body,anime_id=excluded.anime_id
          RETURNING id`).bind(kind,title,bodyText,aid,draftId).first();
        await bumpRev(env);return out({id:Number(saved.id)},201);
      }
      const r=await env.DB.prepare('INSERT INTO articles(kind,title,body,anime_id) VALUES(?,?,?,?)').bind(kind,title,bodyText,aid).run();await bumpRev(env);return out({id:r.meta.last_row_id},201);
    }
    if(d.action==='delete_article'){
      const id=Number(d.id);if(!Number.isInteger(id)||id<1)return out({error:'invalid id'},400);
      await env.DB.batch([env.DB.prepare('DELETE FROM comments WHERE article_id=?').bind(id),env.DB.prepare('DELETE FROM articles WHERE id=?').bind(id)]);await bumpRev(env);return out({ok:1});
    }
    if(d.action==='delete_comment'){
      const id=Number(d.id);if(!Number.isInteger(id)||id<1)return out({error:'invalid id'},400);
      await env.DB.prepare('DELETE FROM comments WHERE id=?').bind(id).run();await bumpRev(env);return out({ok:1});
    }
    if(d.action==='list_communities')return out((await env.DB.prepare('SELECT id,platform,title,description,join_url,embed_url,section,sort_order,is_featured,is_active,created_at,updated_at FROM community_integrations ORDER BY sort_order,id').all()).results);
    if(d.action==='save_community'){
      const id=Number(d.id)||0,platform=String(d.platform||'').toLowerCase(),title=String(d.title||'').trim().slice(0,100),description=String(d.description||'').trim().slice(0,500),join=String(d.join_url||'').trim(),embed=String(d.embed_url||'').trim(),section=String(d.section||'community').slice(0,40),sort=Math.max(0,Math.min(9999,Number(d.sort_order)||100));
      const allowed=['discord','telegram','reddit','youtube','other'];const validUrl=v=>{try{const u=new URL(v);return u.protocol==='https:'}catch{return false}};
      if(!allowed.includes(platform)||!title||!validUrl(join)||(embed&&!validUrl(embed)))return out({error:'Use a supported platform, title and valid HTTPS join/embed URLs.'},400);
      if(embed){const host=new URL(embed).hostname.toLowerCase();const ok=({discord:['discord.com','discord.gg'],telegram:['t.me','telegram.me'],reddit:['reddit.com','www.reddit.com','embed.reddit.com'],youtube:['youtube.com','www.youtube.com','youtu.be','www.youtube-nocookie.com']})[platform]||[];if(!ok.includes(host))return out({error:'The embed URL host does not match the selected platform.'},400)}
      const active=d.is_active===false?0:1,featured=d.is_featured?1:0;
      if(id){await env.DB.prepare('UPDATE community_integrations SET platform=?,title=?,description=?,join_url=?,embed_url=?,section=?,sort_order=?,is_featured=?,is_active=?,updated_at=? WHERE id=?').bind(platform,title,description,join,embed||null,section,sort,featured,active,now(),id).run();return out({ok:true,id});}
      const r=await env.DB.prepare('INSERT INTO community_integrations(platform,title,description,join_url,embed_url,section,sort_order,is_featured,is_active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(platform,title,description,join,embed||null,section,sort,featured,active,now(),now()).run();return out({ok:true,id:r.meta.last_row_id},201);
    }
    if(d.action==='delete_community'){const id=Number(d.id);if(!Number.isInteger(id)||id<1)return out({error:'invalid id'},400);await env.DB.prepare('DELETE FROM community_integrations WHERE id=?').bind(id).run();return out({ok:true});}
    if(d.action==='list_quiz_questions'){
      const rows=(await env.DB.prepare(`SELECT q.id,q.prompt,q.options_json,q.answer_index,q.explanation,q.category,q.difficulty,q.is_published,q.created_at,q.updated_at,
        (SELECT count(*) FROM quiz_daily_sessions s,json_each(s.question_ids) j WHERE CAST(j.value AS INTEGER)=q.id) used_count
        FROM quiz_questions q ORDER BY q.updated_at DESC,q.id DESC LIMIT 500`).all()).results;
      return out(rows.map(q=>({...q,options:JSON.parse(q.options_json)})));
    }
    if(d.action==='save_quiz_question'){
      const id=Number(d.id)||0,prompt=String(d.prompt||'').trim(),category=String(d.category||'').trim(),difficulty=String(d.difficulty||'easy');
      const options=Array.isArray(d.options)?d.options.map(x=>String(x||'').trim()):[],answer=Number(d.answer_index),explanation=String(d.explanation||'').trim();
      const published=d.is_published===true?1:0;
      const normalized=options.map(x=>x.toLocaleLowerCase());
      if(prompt.length<8||prompt.length>300||category.length<2||category.length>60||
        !['easy','medium','hard'].includes(difficulty)||options.length<4||options.length>8||
        options.some(x=>!x||x.length>120)||new Set(normalized).size!==options.length||
        !Number.isInteger(answer)||answer<0||answer>=options.length||explanation.length>600)
        return out({error:'Use a question of 8–300 characters, 4–8 unique options, a valid correct answer, category, difficulty and an explanation up to 600 characters.'},400);
      if(id){
        const existing=await env.DB.prepare('SELECT id FROM quiz_questions WHERE id=?').bind(id).first();
        if(!existing)return out({error:'Question not found.'},404);
        const used=await env.DB.prepare(`SELECT count(*) n FROM quiz_daily_sessions s,json_each(s.question_ids) j WHERE CAST(j.value AS INTEGER)=?`).bind(id).first();
        if(Number(used?.n||0)>0)return out({error:'This question has appeared in a daily challenge and is now immutable to protect saved scores. Create a new question instead.'},409);
        await env.DB.prepare('UPDATE quiz_questions SET prompt=?,options_json=?,answer_index=?,explanation=?,category=?,difficulty=?,is_published=?,updated_at=? WHERE id=?')
          .bind(prompt,JSON.stringify(options),answer,explanation,category,difficulty,published,now(),id).run();
        return out({ok:true,id});
      }
      const result=await env.DB.prepare('INSERT INTO quiz_questions(prompt,options_json,answer_index,explanation,category,difficulty,is_published,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)')
        .bind(prompt,JSON.stringify(options),answer,explanation,category,difficulty,published,now(),now()).run();
      return out({ok:true,id:Number(result.meta.last_row_id)},201);
    }
    if(d.action==='archive_quiz_question'){
      const id=Number(d.id);if(!Number.isInteger(id)||id<1)return out({error:'Invalid question ID.'},400);
      const used=await env.DB.prepare(`SELECT count(*) n FROM quiz_daily_sessions s,json_each(s.question_ids) j WHERE CAST(j.value AS INTEGER)=?`).bind(id).first();
      if(Number(used?.n||0)>0)return out({error:'This question is part of a saved daily challenge and cannot be archived.'},409);
      const result=await env.DB.prepare('UPDATE quiz_questions SET is_published=0,updated_at=? WHERE id=?').bind(now(),id).run();
      return result.meta.changes?out({ok:true}):out({error:'Question not found.'},404);
    }
    return out({error:'unknown action'},400);
  }catch(e){console.error('studio bridge:',e&&e.message);return out({error:'bridge operation failed'},500)}


}
export default{async fetch(req,env,ctx){
  const u=new URL(req.url),p=u.pathname,M=req.method,h=cors(req,env);let m;
  const R=(d,s,cc)=>new Response(JSON.stringify(d),{status:s||200,headers:{'Content-Type':'application/json','Cache-Control':cc||'no-store',...h}});
  if(M==='OPTIONS')return new Response(null,{status:204,headers:h});
  try{
    if(p==='/api/studio/bridge'&&M==='POST')return await studioBridge(req,env);
    if(p==='/api/analytics/pageview'&&M==='POST'){
      const d=await body(req,512);if(d===null)return R({detail:'too big'},413);
      const allowed=new Set(['home','articles','article','news','anime','season','trending','listen','social','community']);
      const route=String(d.route||'').trim().toLowerCase();
      const contentId=d.content_id==null?null:Number(d.content_id);
      const referrer=String(d.referrer_host||'').trim().toLowerCase();
      const validHost=!referrer||(referrer.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*$/.test(referrer));
      if(!allowed.has(route))return R({detail:'invalid route'},400);
      if(contentId!==null&&(!Number.isInteger(contentId)||contentId<1||contentId>2000000000))return R({detail:'invalid content id'},400);
      if(route==='article'&&contentId===null)return R({detail:'content id required'},400);
      if(contentId!==null&&!['article','anime'].includes(route))return R({detail:'content id not allowed for this route'},400);
      if(!validHost)return R({detail:'invalid referrer host'},400);
      const analyticsSecret=String(env.ANALYTICS_HASH_SECRET||'');
      if(enc.encode(analyticsSecret).byteLength<32)return R({detail:'analytics unavailable'},503);
      if(await hit(env,req,'pageview',30,60))return R({detail:'slow down'},429);
      const ip=req.headers.get('CF-Connecting-IP')||'?';
      const month=new Date().toISOString().slice(0,7);
      const visitorHash=await hmacHex(analyticsSecret,ip+'|'+month+'|marimoblog-pageview');
      await env.DB.prepare('INSERT INTO page_views(route,content_id,referrer_host,visitor_hash,created_at) VALUES(?,?,?,?,?)').bind(route,contentId,referrer,visitorHash,now()).run();
      if(Math.random()<0.01)await env.DB.prepare('DELETE FROM page_views WHERE created_at<?').bind(now()-90*86400).run();
      return R({ok:true},202);
    }
    if(p==='/api/gql'&&M==='POST'){ // fallback only: lets the page reach AniList through us if a visitor's browser cannot
      const b=await req.text();if(b.length>LIM.gql)return R({detail:'too big'},413);
      let q;try{q=JSON.parse(b)}catch(e){return R({detail:'bad request'},400)}
      if(!q||typeof q.query!=='string'||q.query.length>6000||/\bmutation\b/i.test(q.query))return R({detail:'bad request'},400);
      const ck=new Request('https://nx.cache/'+await hex(b)),c=caches.default,cached=await c.match(ck);
      if(cached)return new Response(cached.body,{status:200,headers:{'Content-Type':'application/json',...h}});
      if(await hit(env,req,'gql',30,60))return R({detail:'slow down'},429);
      const r=await fetch('https://graphql.anilist.co',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:b}),t=await r.text();
      if(r.ok)ctx.waitUntil(c.put(ck,new Response(t,{headers:{'Content-Type':'application/json','Cache-Control':'max-age=600'}})));
      return new Response(t,{status:r.status,headers:{'Content-Type':'application/json',...h}});
    }
    if(p==='/api/export'&&M==='GET'){ // read by the 15-minute GitHub job; ?fp= lets it skip all the heavy reads when nothing changed
      const f={fp:await fingerprint(env)};
      if(u.searchParams.get('fp')===f.fp)return R({unchanged:true,fp:f.fp});
      const last='where article_id in (select id from articles order by id desc limit 60)';
      const A=(await env.DB.prepare('select id,kind,title,body,anime_id,created from articles order by id desc limit 60').all()).results;
      const N={};(await env.DB.prepare('select article_id,count(*) n from comments '+last+' group by article_id').all()).results.forEach(r=>N[r.article_id]=r.n);
      let size=0;const out=[];for(const a of A){size+=(a.body||'').length;if(out.length&&size>600000)break;out.push({...a,comments:N[a.id]||0})} // keeps the response (and Worker CPU) bounded; older ones fall back to live reads
      const C={};if(out.length){const ids=out.map(a=>a.id),slots=ids.map(()=>'?').join(',');const rows=(await env.DB.prepare('select id,article_id,name,text,created from (select id,article_id,name,text,created,row_number() over(partition by article_id order by id desc) rn from comments where article_id in ('+slots+')) where rn<=30 order by id desc').bind(...ids).all()).results;rows.forEach(r=>{const l=C[r.article_id]=C[r.article_id]||[];l.push({id:r.id,name:r.name,text:r.text,created:r.created})})}
      return R({fp:f.fp,articles:out,comments:C,poll:await activePoll(env)});
    }

    if(p==='/api/quiz/categories'&&M==='GET'){
      const categories=(await env.DB.prepare('SELECT category,count(*) questions FROM quiz_questions WHERE is_published=1 GROUP BY category ORDER BY category COLLATE NOCASE').all()).results;
      return R(categories,'200','public, max-age=300, s-maxage=300');
    }
    if(p==='/api/quiz/practice'&&M==='GET'){
      if(await hit(env,req,'quiz_practice',20,60))return R({detail:'slow down'},429);
      const category=String(u.searchParams.get('category')||'').trim(),difficulty=String(u.searchParams.get('difficulty')||'').trim().toLowerCase();
      if(category.length>60|| (difficulty&&!['easy','medium','hard'].includes(difficulty)))return R({detail:'invalid practice filter'},400);
      const bank=(await env.DB.prepare("SELECT id,options_json FROM quiz_questions WHERE is_published=1 AND (?='' OR category=?) AND (?='' OR difficulty=?) ORDER BY id DESC LIMIT 500").bind(category,category,difficulty,difficulty).all()).results;
      if(bank.length<5)return R({detail:'Choose a broader category or difficulty; this selection needs at least five published questions.'},422);
      const chosen=shuffleQuiz(bank).slice(0,5),ids=chosen.map(q=>q.id),orders=chosen.map(q=>shuffleQuiz(JSON.parse(q.options_json).map((_,i)=>i)));
      const questions=await quizQuestionRows(env,ids,orders,true);
      return R({mode:'practice',category:category||'All anime',difficulty:difficulty||'any',questions});
    }
    if(p==='/api/quiz/daily'&&M==='GET'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to start your daily challenge'},401);
      if(await hit(env,req,'quiz_daily',12,60))return R({detail:'slow down'},429);
      await ensureQuizProfile(env,user);
      try{return R(await quizDailySession(env,user))}catch(e){if(e.message==='QUIZ_BANK_NOT_READY')return R({detail:'the daily quiz is being prepared'},503);throw e}
    }
    if(p==='/api/quiz/daily/answer'&&M==='POST'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to answer the daily challenge'},401);
      if(await hit(env,req,'quiz_answer',30,60))return R({detail:'slow down'},429);
      const d=await body(req,2048);if(d===null)return R({detail:'too big'},413);
      const sessionId=String(d.session_id||''),questionId=Number(d.question_id),choice=Number(d.choice_index);
      if(!/^[0-9a-f-]{36}$/i.test(sessionId)||!Number.isInteger(questionId)||questionId<1||!Number.isInteger(choice)||choice<0||choice>7)return R({detail:'invalid answer'},400);
      const session=await env.DB.prepare('SELECT * FROM quiz_daily_sessions WHERE session_id=? AND user_id=?').bind(sessionId,user.id).first();
      if(!session)return R({detail:'daily session not found'},404);
      if(session.day_key!==istDayKey())return R({detail:'daily challenge expired; start today’s challenge'},410);
      if(session.completed_at)return R({detail:'daily challenge already completed'},409);
      const ids=JSON.parse(session.question_ids),orders=JSON.parse(session.option_orders_json),index=Number(session.answered_count);
      if(index>=ids.length||ids[index]!==questionId)return R({detail:'answer the current question first'},409);
      const question=await env.DB.prepare('SELECT options_json,answer_index,explanation FROM quiz_questions WHERE id=? AND is_published=1').bind(questionId).first();
      if(!question)return R({detail:'question unavailable'},410);
      const order=orders[index],originalChoice=order[choice];
      if(!Number.isInteger(originalChoice))return R({detail:'invalid answer choice'},400);
      const isCorrect=originalChoice===question.answer_index?1:0;
      const inserted=await env.DB.prepare('INSERT OR IGNORE INTO quiz_answers(session_id,question_id,choice_index,is_correct,answered_at) VALUES(?,?,?,?,?)').bind(sessionId,questionId,originalChoice,isCorrect,now()).run();
      if(!inserted.meta.changes)return R({detail:'this question was already answered'},409);
      const nextCount=index+1,nextCorrect=Number(session.correct_count)+isCorrect,completed=nextCount===ids.length;
      const awardPoints=completed?(nextCorrect*100+(nextCorrect===5?100:0)+50):0;
      const updated=await env.DB.prepare('UPDATE quiz_daily_sessions SET answered_count=?,correct_count=?,completed_at=CASE WHEN ?=1 THEN COALESCE(completed_at,?) ELSE completed_at END,points=CASE WHEN ?=1 THEN ? ELSE points END WHERE session_id=? AND answered_count=? AND completed_at IS NULL')
        .bind(nextCount,nextCorrect,completed?1:0,now(),completed?1:0,awardPoints,sessionId,index).run();
      if(!updated.meta.changes)return R({detail:'answer was already recorded'},409);
      const final=completed?await quizComplete(env,user,session,session.day_key,nextCorrect):null;
      return R({correct:!!isCorrect,correct_index:order.indexOf(question.answer_index),explanation:question.explanation,answered_count:nextCount,correct_count:nextCorrect,completed,points:final?.points||0,streak:final?.streak||null,longest_streak:final?.longest_streak||null});
    }
    if(p==='/api/quiz/leaderboard'&&M==='GET'){
      const period=u.searchParams.get('period')==='week'?'week':'all';
      return R(await quizLeaderboard(env,period),'200','public, max-age=30, s-maxage=60');
    }
    if(p==='/api/quiz/leaderboard/opt-in'&&M==='POST'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to join the leaderboard'},401);
      const d=await body(req,1024);if(d===null)return R({detail:'too big'},413);
      if(typeof d.opt_in!=='boolean')return R({detail:'opt_in must be true or false'},400);
      await ensureQuizProfile(env,user);
      await env.DB.prepare('UPDATE quiz_profiles SET leaderboard_opt_in=?,updated_at=? WHERE user_id=?').bind(d.opt_in?1:0,now(),user.id).run();
      return R({ok:true,leaderboard_opt_in:d.opt_in});
    }
    if(p==='/api/debates'&&M==='GET'){
      const limit=Math.min(30,Math.max(1,Number(u.searchParams.get('limit'))||20)),before=Number(u.searchParams.get('before')||0),spoiler=String(u.searchParams.get('spoiler')||'NONE').toUpperCase(),rank={NONE:0,SEASON:1,SERIES:2}[spoiler];
      if(!Number.isSafeInteger(before)||before<0||rank===undefined)return R({detail:'invalid cursor or spoiler scope'},400);
      const rows=(await env.DB.prepare("SELECT d.id,d.user_id,d.topic,d.series,CASE WHEN CASE d.spoiler_scope WHEN 'NONE' THEN 0 WHEN 'SEASON' THEN 1 ELSE 2 END<=? THEN d.context ELSE '' END context,d.for_label,d.against_label,d.spoiler_scope,d.created_at,(SELECT count(*) FROM reader_debate_votes v WHERE v.debate_id=d.id AND v.side='FOR') votes_for,(SELECT count(*) FROM reader_debate_votes v WHERE v.debate_id=d.id AND v.side='AGAINST') votes_against,(SELECT count(*) FROM reader_debate_replies r WHERE r.debate_id=d.id AND r.status='PUBLISHED') replies FROM reader_debates d WHERE d.status='PUBLISHED' AND (?=0 OR d.id<?) ORDER BY d.id DESC LIMIT ?").bind(rank,before,before,limit).all()).results;
      return R({debates:rows},200,'public, max-age=15, s-maxage=30');
    }
    if(p==='/api/debates'&&M==='POST'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to create a debate'},401);
      if(await hit(env,req,'debate_create',4,3600))return R({detail:'debate creation limit reached'},429);
      const d=await body(req,4096);if(d===null)return R({detail:'too big'},413);
      const topic=String(d.topic||'').trim(),series=String(d.series||'').trim(),context=String(d.context||'').trim(),forLabel=String(d.for_label||'For').trim(),againstLabel=String(d.against_label||'Against').trim(),spoiler=String(d.spoiler_scope||'NONE');
      if(topic.length<8||topic.length>180||series.length>100||context.length>1600||!forLabel||forLabel.length>60||!againstLabel||againstLabel.length>60||!['NONE','SEASON','SERIES'].includes(spoiler))return R({detail:'invalid debate fields'},400);
      const r=await env.DB.prepare("INSERT INTO reader_debates(user_id,topic,series,context,for_label,against_label,spoiler_scope,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'PENDING',?,?)").bind(user.id,topic,series,context,forLabel,againstLabel,spoiler,now(),now()).run();
      return R({ok:true,id:Number(r.meta.last_row_id),status:'PENDING'},201,'private, no-store');
    }
    const debateMatch=p.match(/^\/api\/debates\/(\d+)(?:\/(vote|replies|report))?$/);
    if(debateMatch){
      const id=Number(debateMatch[1]),action=debateMatch[2]||'detail',spoiler=String(u.searchParams.get('spoiler')||'NONE').toUpperCase(),rank={NONE:0,SEASON:1,SERIES:2}[spoiler];
      if(!Number.isSafeInteger(id)||id<1||rank===undefined)return R({detail:'invalid debate id or spoiler scope'},400);
      const debate=await env.DB.prepare("SELECT id,user_id,topic,series,context,for_label,against_label,spoiler_scope,created_at FROM reader_debates WHERE id=? AND status='PUBLISHED'").bind(id).first();
      if(!debate)return R({detail:'debate not found'},404);
      if(M==='GET'&&action==='detail'){
        const replies=(await env.DB.prepare("SELECT id,user_id,CASE WHEN spoiler=1 AND ?=0 THEN '' ELSE body END body,spoiler,created_at FROM reader_debate_replies WHERE debate_id=? AND status='PUBLISHED' ORDER BY id DESC LIMIT 50").bind(u.searchParams.get('reveal_replies')==='1'?1:0,id).all()).results;
        const counts=await env.DB.prepare("SELECT sum(side='FOR') votes_for,sum(side='AGAINST') votes_against FROM reader_debate_votes WHERE debate_id=?").bind(id).first();
        const reveal=({NONE:0,SEASON:1,SERIES:2}[debate.spoiler_scope]||0)<=rank;
        return R({...debate,context:reveal?debate.context:'',spoiler_hidden:!reveal,votes_for:Number(counts.votes_for||0),votes_against:Number(counts.votes_against||0),replies:replies.map(x=>({...x,spoiler:!!x.spoiler}))},200,'public, max-age=10');
      }
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to participate'},401);
      if(M==='POST'&&action==='vote'){
        const d=await body(req,1024);if(d===null)return R({detail:'too big'},413);
        const side=String(d.side||'');if(!['FOR','AGAINST'].includes(side))return R({detail:'side must be FOR or AGAINST'},400);
        if(debate.user_id===user.id)return R({detail:'authors cannot vote on their own debate'},403);
        await env.DB.prepare('INSERT INTO reader_debate_votes(debate_id,user_id,side,created_at,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(debate_id,user_id) DO UPDATE SET side=excluded.side,updated_at=excluded.updated_at').bind(id,user.id,side,now(),now()).run();
        return R({ok:true,side});
      }
      if(M==='POST'&&action==='replies'){
        if(await hit(env,req,'debate_reply',12,3600))return R({detail:'reply limit reached'},429);
        const d=await body(req,2048);if(d===null)return R({detail:'too big'},413);
        const text=typeof d.body==='string'?d.body.trim():'',spoiler=d.spoiler?1:0;
        if(!text||text.length>1200)return R({detail:'reply must be 1–1200 characters'},400);
        const r=await env.DB.prepare("INSERT INTO reader_debate_replies(debate_id,user_id,body,spoiler,status,created_at) VALUES(?,?,?,?, 'PUBLISHED', ?)").bind(id,user.id,text,spoiler,now()).run();
        return R({ok:true,id:Number(r.meta.last_row_id)},201);
      }
      if(M==='POST'&&action==='report'){
        const d=await body(req,2048);if(d===null)return R({detail:'too big'},413);
        const reason=String(d.reason||'OTHER'),details=String(d.details||'').trim();
        if(!['SPAM','HARASSMENT','HATE','SPOILERS','MISINFORMATION','OTHER'].includes(reason)||details.length>1000)return R({detail:'invalid report'},400);
        await env.DB.prepare("INSERT OR IGNORE INTO reader_ugc_reports(reporter_id,content_type,content_id,reason,details,status,created_at) VALUES(?,'DEBATE',?,?,?,'OPEN',?)").bind(user.id,id,reason,details,now()).run();
        return R({ok:true,received:true});
      }
    }
    const replyReport=p.match(/^\/api\/debate-replies\/(\d+)\/report$/);
    if(replyReport&&M==='POST'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to report a reply'},401);
      if(await hit(env,req,'ugc_report_write',8,3600))return R({detail:'report limit reached; try again later'},429);
      const id=Number(replyReport[1]),reply=await env.DB.prepare("SELECT id FROM reader_debate_replies WHERE id=? AND status='PUBLISHED'").bind(id).first();
      if(!reply)return R({detail:'reply not found'},404);
      const d=await body(req,2048);if(d===null)return R({detail:'too big'},413);
      const reason=String(d.reason||'OTHER'),details=String(d.details||'').trim();
      if(!['SPAM','HARASSMENT','HATE','SPOILERS','MISINFORMATION','OTHER'].includes(reason)||details.length>1000)return R({detail:'invalid report'},400);
      await env.DB.prepare("INSERT OR IGNORE INTO reader_ugc_reports(reporter_id,content_type,content_id,reason,details,status,created_at) VALUES(?,'DEBATE_REPLY',?,?,?,'OPEN',?)").bind(user.id,id,reason,details,now()).run();
      return R({ok:true,received:true});
    }
    if(p==='/api/tier-lists'&&M==='GET'){
      const limit=Math.min(30,Math.max(1,Number(u.searchParams.get('limit'))||20)),before=Number(u.searchParams.get('before')||0);
      if(!Number.isSafeInteger(before)||before<0)return R({detail:'invalid cursor'},400);
      const rows=(await env.DB.prepare("SELECT l.id,l.user_id,l.title,l.description,l.updated_at,(SELECT count(*) FROM reader_tier_list_votes v WHERE v.list_id=l.id) votes,(SELECT count(*) FROM reader_tier_list_items i WHERE i.list_id=l.id) item_count FROM reader_tier_lists l WHERE l.status='PUBLISHED' AND (?=0 OR l.id<?) ORDER BY l.id DESC LIMIT ?").bind(before,before,limit).all()).results;
      return R({tier_lists:rows},200,'public, max-age=15, s-maxage=30');
    }
    if(p==='/api/tier-lists'&&M==='POST'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to create a tier list'},401);
      if(await hit(env,req,'tier_list_create',5,3600))return R({detail:'tier-list creation limit reached'},429);
      const d=await body(req,12000);if(d===null)return R({detail:'too big'},413);
      const title=String(d.title||'').trim(),description=String(d.description||'').trim(),items=Array.isArray(d.items)?d.items:[];
      if(title.length<2||title.length>100||description.length>600||items.length<1||items.length>40)return R({detail:'provide a title and 1–40 items'},400);
      const seen=new Set(),clean=[];
      for(const x of items){const mediaId=Number(x?.media_id),name=String(x?.media_title||'').trim(),tier=String(x?.tier||'B');if(!Number.isSafeInteger(mediaId)||mediaId<1||mediaId>2147483647||!name||name.length>180||!['S','A','B','C','D','F'].includes(tier)||seen.has(mediaId))return R({detail:'invalid or duplicate tier-list item'},400);seen.add(mediaId);clean.push({mediaId,name,tier})}
      const r=await env.DB.prepare("INSERT INTO reader_tier_lists(user_id,title,description,status,created_at,updated_at) VALUES(?,?,?,'PENDING',?,?)").bind(user.id,title,description,now(),now()).run(),id=Number(r.meta.last_row_id);
      await env.DB.batch(clean.map((x,i)=>env.DB.prepare('INSERT INTO reader_tier_list_items(list_id,media_id,media_title,tier,position) VALUES(?,?,?,?,?)').bind(id,x.mediaId,x.name,x.tier,i)));
      return R({ok:true,id,status:'PENDING'},201,'private, no-store');
    }
    const tierMatch=p.match(/^\/api\/tier-lists\/(\d+)(?:\/(vote|report))?$/);
    if(tierMatch){
      const id=Number(tierMatch[1]),action=tierMatch[2]||'detail';
      if(!Number.isSafeInteger(id)||id<1)return R({detail:'invalid tier-list id'},400);
      const list=await env.DB.prepare("SELECT id,user_id,title,description,updated_at FROM reader_tier_lists WHERE id=? AND status='PUBLISHED'").bind(id).first();
      if(!list)return R({detail:'tier list not found'},404);
      if(M==='GET'&&action==='detail'){
        const items=(await env.DB.prepare('SELECT media_id,media_title,tier,position FROM reader_tier_list_items WHERE list_id=? ORDER BY CASE tier WHEN \'S\' THEN 1 WHEN \'A\' THEN 2 WHEN \'B\' THEN 3 WHEN \'C\' THEN 4 WHEN \'D\' THEN 5 ELSE 6 END,position').bind(id).all()).results;
        const votes=await env.DB.prepare('SELECT count(*) n FROM reader_tier_list_votes WHERE list_id=?').bind(id).first();
        return R({...list,votes:Number(votes.n||0),items},200,'public, max-age=10');
      }
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to vote or report'},401);
      if(M==='POST'&&action==='vote'){
        if(list.user_id===user.id)return R({detail:'authors cannot vote on their own list'},403);
        await env.DB.prepare('INSERT OR IGNORE INTO reader_tier_list_votes(list_id,user_id,created_at) VALUES(?,?,?)').bind(id,user.id,now()).run();
        return R({ok:true,voted:true});
      }
      if(M==='POST'&&action==='report'){
        const d=await body(req,2048);if(d===null)return R({detail:'too big'},413);
        const reason=String(d.reason||'OTHER'),details=String(d.details||'').trim();
        if(!['SPAM','HARASSMENT','HATE','SPOILERS','MISINFORMATION','OTHER'].includes(reason)||details.length>1000)return R({detail:'invalid report'},400);
        await env.DB.prepare("INSERT OR IGNORE INTO reader_ugc_reports(reporter_id,content_type,content_id,reason,details,status,created_at) VALUES(?,'TIER_LIST',?,?,?,'OPEN',?)").bind(user.id,id,reason,details,now()).run();
        return R({ok:true,received:true});
      }
    }
    if(p==='/api/detective/leaderboard'&&M==='GET'){
      const day=istDayKey(),rows=(await env.DB.prepare("SELECT p.display_name,a.attempts,a.hints_used,a.solved_at FROM detective_daily_attempts a JOIN quiz_profiles p ON p.user_id=a.user_id WHERE a.day_key=? AND a.solved=1 AND p.leaderboard_opt_in=1 ORDER BY a.attempts,a.hints_used,a.solved_at LIMIT 25").bind(day).all()).results;
      return R({day_key:day,leaders:rows.map((x,i)=>({rank:i+1,display_name:x.display_name||'Reader',attempts:Number(x.attempts),hints_used:Number(x.hints_used),solved_at:Number(x.solved_at||0)}))},200,'public, max-age=30,s-maxage=60');
    }
    if(p==='/api/detective/daily'&&M==='GET'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to play the daily Detective'},401);
      const day=istDayKey(),c=await env.DB.prepare("SELECT day_key,title,prompt,clues_json,hints_json,explanation,source_url FROM detective_daily_cases WHERE day_key=? AND status='PUBLISHED'").bind(day).first();
      if(!c)return R({detail:'today’s Detective case is being prepared'},503);
      await env.DB.prepare('INSERT OR IGNORE INTO detective_daily_attempts(day_key,user_id) VALUES(?,?)').bind(day,user.id).run();
      const a=await env.DB.prepare('SELECT hints_used,attempts,solved FROM detective_daily_attempts WHERE day_key=? AND user_id=?').bind(day,user.id).first();
      return R({day_key:day,title:c.title,prompt:c.prompt,clues:JSON.parse(c.clues_json),hints_available:Math.max(0,JSON.parse(c.hints_json).length-a.hints_used),hints_used:a.hints_used,attempts:a.attempts,solved:!!a.solved,explanation:a.solved?c.explanation:null,source_url:a.solved?c.source_url:null},200,'private, no-store');
    }
    if((p==='/api/detective/daily/hint'||p==='/api/detective/daily/answer')&&M==='POST'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to use Detective hints or submit an answer'},401);
      const day=istDayKey(),c=await env.DB.prepare("SELECT hints_json,answer_hash,explanation FROM detective_daily_cases WHERE day_key=? AND status='PUBLISHED'").bind(day).first();
      if(!c)return R({detail:'today’s Detective case is being prepared'},503);
      const a=await env.DB.prepare('SELECT hints_used,attempts,solved FROM detective_daily_attempts WHERE day_key=? AND user_id=?').bind(day,user.id).first();
      if(!a)await env.DB.prepare('INSERT OR IGNORE INTO detective_daily_attempts(day_key,user_id) VALUES(?,?)').bind(day,user.id).run();
      const current=a||{hints_used:0,attempts:0,solved:0};
      if(p.endsWith('/hint')){
        if(current.solved)return R({detail:'case already solved'},409);
        const hints=JSON.parse(c.hints_json);if(current.hints_used>=Math.min(3,hints.length))return R({detail:'no hints remaining'},429);
        const hint=hints[current.hints_used];
        await env.DB.prepare('UPDATE detective_daily_attempts SET hints_used=hints_used+1 WHERE day_key=? AND user_id=?').bind(day,user.id).run();
        return R({hint,hints_used:current.hints_used+1,hints_remaining:hints.length-current.hints_used-1});
      }
      const d=await body(req,1024);if(d===null)return R({detail:'too big'},413);
      const answer=typeof d.answer==='string'?d.answer.trim().toLocaleLowerCase('en-US'):'';
      if(answer.length<1||answer.length>120)return R({detail:'answer must be 1–120 characters'},400);
      if(current.solved)return R({correct:true,already_solved:true,explanation:c.explanation});
      if(current.attempts>=10)return R({detail:'daily attempt limit reached'},429);
      const correct=(await hex(answer))===c.answer_hash;
      await env.DB.prepare('UPDATE detective_daily_attempts SET attempts=attempts+1,solved=?,solved_at=? WHERE day_key=? AND user_id=?').bind(correct?1:0,correct?now():null,day,user.id).run();
      return R({correct,attempts_remaining:9-current.attempts,explanation:correct?c.explanation:null});
    }
    const mediaId=Number(u.searchParams.get('media_id')),spoiler=String(u.searchParams.get('spoiler')||'NONE').toUpperCase(),spoilerRank={NONE:0,SEASON:1,SERIES:2},spoilerMax=spoilerRank[spoiler];
    if(p==='/api/discovery/relationships'&&M==='GET'){
      if(!Number.isSafeInteger(mediaId)||mediaId<1||spoilerMax===undefined)return R({detail:'valid media_id and spoiler scope required'},400);
      const rows=(await env.DB.prepare("SELECT id,from_character_id,to_character_id,relation,evidence,source_title,source_url,confidence,spoiler_level,spoiler_scope FROM anime_story_edges WHERE source_media_id=? AND status='PUBLISHED' AND CASE spoiler_level WHEN 'NONE' THEN 0 WHEN 'SEASON' THEN 1 ELSE 2 END<=? ORDER BY relation,from_character_id").bind(mediaId,spoilerMax).all()).results;
      return R({relationships:rows},200,'public, max-age=60,s-maxage=120');
    }
    if(p==='/api/discovery/manga-mappings'&&M==='GET'){
      const mangaId=Number(u.searchParams.get('manga_id')),animeId=Number(u.searchParams.get('anime_id'));
      if(!Number.isSafeInteger(mangaId)||mangaId<1||!Number.isSafeInteger(animeId)||animeId<1||spoilerMax===undefined)return R({detail:'valid manga_id, anime_id and spoiler scope required'},400);
      const rows=(await env.DB.prepare("SELECT id,manga_id,anime_id,chapter_start,chapter_end,episode_start,episode_end,mapping_type,evidence,source_title,source_url,confidence,spoiler_level FROM manga_episode_mappings WHERE manga_id=? AND anime_id=? AND status='PUBLISHED' AND CASE spoiler_level WHEN 'NONE' THEN 0 WHEN 'SEASON' THEN 1 ELSE 2 END<=? ORDER BY chapter_start,episode_start").bind(mangaId,animeId,spoilerMax).all()).results;
      return R({mappings:rows},200,'public, max-age=60,s-maxage=120');
    }
    if(p==='/api/discovery/timeline'&&M==='GET'){
      let franchise=String(u.searchParams.get('franchise_key')||'').trim();const media=Number(u.searchParams.get('media_id')),order=String(u.searchParams.get('order_type')||'WATCH_ORDER').toUpperCase();
      if(!franchise&&Number.isSafeInteger(media)&&media>0){const found=await env.DB.prepare("SELECT franchise_key FROM anime_timeline_entries WHERE media_id=? AND status='PUBLISHED' LIMIT 1").bind(media).first();franchise=found?.franchise_key||''}
      if(franchise.length<2||franchise.length>100||!['RELEASE','CHRONOLOGICAL','WATCH_ORDER'].includes(order)||spoilerMax===undefined)return R({detail:'valid franchise_key or mapped media_id, order_type and spoiler scope required'},400);
      const rows=(await env.DB.prepare("SELECT id,franchise_key,media_id,media_title,order_type,position,notes,source_title,source_url,spoiler_level FROM anime_timeline_entries WHERE franchise_key=? AND order_type=? AND status='PUBLISHED' AND CASE spoiler_level WHEN 'NONE' THEN 0 WHEN 'SEASON' THEN 1 ELSE 2 END<=? ORDER BY position").bind(franchise,order,spoilerMax).all()).results;
      return R({franchise_key:franchise,order_type:order,entries:rows},200,'public, max-age=60,s-maxage=120');
    }
    if(p==='/api/graph/workspaces'&&M==='GET'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to access saved graph workspaces'},401);
      const active=(await env.DB.prepare("SELECT 1 FROM reader_entitlements WHERE user_id=? AND entitlement IN ('premium','creator_tools') AND status='active' AND starts_at<=? AND (expires_at IS NULL OR expires_at>?) LIMIT 1").bind(user.id,now(),now()).first());
      if(!active)return R({detail:'Premium access required'},403);
      const rows=(await env.DB.prepare('SELECT id,title,filters_json,path_json,created_at,updated_at FROM reader_graph_workspaces WHERE user_id=? ORDER BY updated_at DESC LIMIT 50').bind(user.id).all()).results;
      return R({workspaces:rows.map(x=>({...x,filters:JSON.parse(x.filters_json),path:JSON.parse(x.path_json)}))},200,'private, no-store');
    }
    if(p==='/api/graph/workspaces'&&M==='POST'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to save graph workspaces'},401);
      const active=await env.DB.prepare("SELECT 1 FROM reader_entitlements WHERE user_id=? AND entitlement IN ('premium','creator_tools') AND status='active' AND starts_at<=? AND (expires_at IS NULL OR expires_at>?) LIMIT 1").bind(user.id,now(),now()).first();
      if(!active)return R({detail:'Premium access required'},403);
      const d=await body(req,12000);if(d===null)return R({detail:'too big'},413);
      const title=String(d.title||'').trim(),filters=d.filters||{},path=d.path||[];
      if(title.length<2||title.length>100||!filters||typeof filters!=='object'||Array.isArray(filters)||!Array.isArray(path)||path.length>50)return R({detail:'invalid graph workspace'},400);
      const filtersJson=JSON.stringify(filters),pathJson=JSON.stringify(path);
      if(filtersJson.length>5000||pathJson.length>5000)return R({detail:'workspace too large'},413);
      const count=await env.DB.prepare('SELECT count(*) n FROM reader_graph_workspaces WHERE user_id=?').bind(user.id).first();
      if(Number(count.n)>=100)return R({detail:'workspace limit reached'},429);
      const r=await env.DB.prepare('INSERT INTO reader_graph_workspaces(user_id,title,filters_json,path_json,created_at,updated_at) VALUES(?,?,?,?,?,?)').bind(user.id,title,filtersJson,pathJson,now(),now()).run();
      return R({ok:true,id:Number(r.meta.last_row_id)},201,'private, no-store');
    }
    if(p==='/api/graph/workspaces'&&M==='DELETE'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in required'},401);
      const id=Number(u.searchParams.get('id'));if(!Number.isSafeInteger(id)||id<1)return R({detail:'valid workspace id required'},400);
      const r=await env.DB.prepare('DELETE FROM reader_graph_workspaces WHERE id=? AND user_id=?').bind(id,user.id).run();
      return R({ok:true,deleted:Number(r.meta.changes||0)});
    }
    if(p==='/api/creator/submissions'&&(M==='GET'||M==='POST')){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to access Creator tools'},401);
      const entitlement=await env.DB.prepare("SELECT 1 FROM reader_entitlements WHERE user_id=? AND entitlement='creator_tools' AND status='active' AND starts_at<=? AND (expires_at IS NULL OR expires_at>?)").bind(user.id,now(),now()).first();
      if(!entitlement)return R({detail:'Creator access is required'},403);
      if(M==='GET'){
        const rows=(await env.DB.prepare('SELECT id,kind,title,anime_id,status,studio_draft_id,public_article_id,created_at,updated_at FROM creator_submissions WHERE user_id=? ORDER BY updated_at DESC LIMIT 100').bind(user.id).all()).results;
        return R({submissions:rows},200,'private, no-store');
      }
      if(await hit(env,req,'creator_submission_write',5,3600))return R({detail:'submission limit reached'},429);
      const d=await body(req,64000);if(d===null)return R({detail:'too big'},413);
      const title=String(d.title||'').trim(),content=String(d.body||'').trim(),kind=String(d.kind||'News').trim(),animeId=d.anime_id==null||d.anime_id===''?null:Number(d.anime_id);
      if(!title||title.length>200||!content||content.length>60000||!kind||kind.length>30||(animeId!==null&&(!Number.isSafeInteger(animeId)||animeId<1||animeId>=2e9)))return R({detail:'invalid creator submission fields'},400);
      const r=await env.DB.prepare("INSERT INTO creator_submissions(user_id,kind,title,body,anime_id,status,created_at,updated_at) VALUES(?,?,?,?,?,'SUBMITTED',?,?)").bind(user.id,kind,title,content,animeId,now(),now()).run();
      return R({ok:true,id:Number(r.meta.last_row_id),status:'SUBMITTED'},201,'private, no-store');
    }
    if(p==='/api/creator/analytics'&&M==='GET'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to view Creator analytics'},401);
      const entitlement=await env.DB.prepare("SELECT 1 FROM reader_entitlements WHERE user_id=? AND entitlement='creator_tools' AND status='active' AND starts_at<=? AND (expires_at IS NULL OR expires_at>?)").bind(user.id,now(),now()).first();
      if(!entitlement)return R({detail:'Creator access is required'},403);
      if(await hit(env,req,'creator_analytics_read',20,60))return R({detail:'slow down'},429);
      const since7=now()-7*86400,since30=now()-30*86400;
      const totals=await env.DB.prepare("SELECT count(*) total_views,count(DISTINCT visitor_hash) unique_readers_30d,sum(CASE WHEN created_at>=? THEN 1 ELSE 0 END) views_7d,sum(CASE WHEN created_at>=? THEN 1 ELSE 0 END) views_30d FROM page_views WHERE route='article' AND created_at>=? AND content_id IN (SELECT public_article_id FROM creator_submissions WHERE user_id=? AND status='PUBLISHED' AND public_article_id IS NOT NULL)").bind(since7,since30,since30,user.id).first();
      const comments=await env.DB.prepare("SELECT count(*) n FROM comments WHERE article_id IN (SELECT public_article_id FROM creator_submissions WHERE user_id=? AND status='PUBLISHED' AND public_article_id IS NOT NULL) AND created>=datetime(?,'unixepoch')").bind(user.id,since30).first();
      const articles=(await env.DB.prepare("SELECT s.id,s.title,s.public_article_id,s.updated_at,(SELECT count(*) FROM page_views v WHERE v.route='article' AND v.content_id=s.public_article_id AND v.created_at>=?) views_30d,(SELECT count(*) FROM comments c WHERE c.article_id=s.public_article_id AND c.created>=datetime(?,'unixepoch')) comments_30d FROM creator_submissions s WHERE s.user_id=? AND s.status='PUBLISHED' AND s.public_article_id IS NOT NULL ORDER BY s.updated_at DESC LIMIT 100").bind(since30,since30,user.id).all()).results;
      return R({articles_published:articles.length,views_7d:Number(totals.views_7d||0),views_30d:Number(totals.views_30d||0),unique_readers_30d:Number(totals.unique_readers_30d||0),comments_30d:Number(comments.n||0),articles},200,'private, no-store');
    }
    if(p==='/api/entitlements'&&M==='GET'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to check membership'},401);
      if(await hit(env,req,'reader_entitlements_read',30,60))return R({detail:'slow down'},429);
      const t=now();
      const rows=(await env.DB.prepare("SELECT entitlement FROM reader_entitlements WHERE user_id=? AND status='active' AND starts_at<=? AND (expires_at IS NULL OR expires_at>?)").bind(user.id,t,t).all()).results;
      const active=new Set(rows.map(x=>x.entitlement));
      const creator=active.has('creator_tools'),premium=active.has('premium')||creator,verified=active.has('verified_badge');
      return R({plan:creator?'creator':premium?'premium':'free',premium,creator,verified});
    }
    if(p==='/api/library'&&M==='GET'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to sync your library'},401);
      if(await hit(env,req,'reader_library_read',30,60))return R({detail:'slow down'},429);
      const rows=(await env.DB.prepare('SELECT url,title,provider,saved_at FROM reader_library_items WHERE user_id=? ORDER BY saved_at DESC LIMIT 500').bind(user.id).all()).results;
      return R(rows.map(x=>({url:x.url,title:x.title,provider:x.provider,savedAt:new Date(Number(x.saved_at)*1000).toISOString()})));
    }
    if(p==='/api/library'&&M==='POST'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to sync your library'},401);
      if(await hit(env,req,'reader_library_write',12,60))return R({detail:'too many sync batches; try again shortly'},429);
      const d=await body(req,128*1024);if(d===null)return R({detail:'too big'},413);
      if(!Array.isArray(d.items)||d.items.length<1||d.items.length>50)return R({detail:'send between 1 and 50 library items per batch'},400);
      const allowed=new Set(['youtube','spotify','soundcloud','twitch','article','external']),seen=new Set(),items=[];
      for(const item of d.items){
        if(!item||typeof item!=='object'||Array.isArray(item))return R({detail:'invalid library item'},400);
        const url=String(item.url||'').trim(),title=String(item.title||'').trim(),provider=String(item.provider||'');
        if(!url||url.length>2048||!title||title.length>240||!allowed.has(provider))return R({detail:'invalid library item fields'},400);
        let parsed;try{parsed=new URL(url)}catch{return R({detail:'invalid library URL'},400)}
        if(parsed.protocol!=='https:'||!parsed.hostname||parsed.username||parsed.password)return R({detail:'library URLs must be secure HTTPS links without embedded credentials'},400);
        if(seen.has(url))return R({detail:'duplicate URL in batch'},400);seen.add(url);
        const hasSavedAt=item.savedAt!==undefined,parsedDate=typeof item.savedAt==='string'?Date.parse(item.savedAt):NaN;
        if(hasSavedAt&&!Number.isFinite(parsedDate))return R({detail:'invalid saved date'},400);
        const savedAt=hasSavedAt?Math.floor(parsedDate/1000):now();
        if(savedAt<946684800||savedAt>now()+86400)return R({detail:'invalid saved date'},400);
        items.push({url,title,provider,savedAt});
      }
      const current=await env.DB.prepare('SELECT count(*) n FROM reader_library_items WHERE user_id=?').bind(user.id).first();
      const present=await env.DB.prepare('SELECT count(*) n FROM reader_library_items WHERE user_id=? AND url IN (SELECT value FROM json_each(?))').bind(user.id,JSON.stringify(items.map(x=>x.url))).first();
      if(Number(current?.n||0)+items.length-Number(present?.n||0)>500)return R({detail:'your account library is limited to 500 saved items'},409);
      const statements=items.map(item=>env.DB.prepare('INSERT INTO reader_library_items(user_id,url,title,provider,saved_at,updated_at) VALUES(?,?,?,?,?,?) ON CONFLICT(user_id,url) DO UPDATE SET title=excluded.title,provider=excluded.provider,saved_at=MAX(reader_library_items.saved_at,excluded.saved_at),updated_at=excluded.updated_at').bind(user.id,item.url,item.title,item.provider,item.savedAt,now()));
      await env.DB.batch(statements);
      return R({ok:true,upserted:items.length});
    }
    if(p==='/api/library'&&M==='DELETE'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to sync your library'},401);
      if(await hit(env,req,'reader_library_delete',30,60))return R({detail:'slow down'},429);
      if(u.searchParams.get('clear')==='1'){
        const result=await env.DB.prepare('DELETE FROM reader_library_items WHERE user_id=?').bind(user.id).run();
        return R({ok:true,removed:Number(result.meta.changes||0)});
      }
      const url=u.searchParams.get('url')||'';
      if(!url||url.length>2048)return R({detail:'valid URL required'},400);
      const result=await env.DB.prepare('DELETE FROM reader_library_items WHERE user_id=? AND url=?').bind(user.id,url).run();
      return R({ok:true,removed:Number(result.meta.changes||0)});
    }
    if(p.startsWith('/api/readers/')&&p.endsWith('/reviews')&&M==='GET'){
      const target=decodeURIComponent(p.slice('/api/readers/'.length,-'/reviews'.length)),before=Number(u.searchParams.get('before')||0),limit=Math.min(50,Math.max(1,Number(u.searchParams.get('limit'))||25));
      if(!target||target.length>80||target.includes('/')||!Number.isSafeInteger(before)||before<0)return R({detail:'valid reader id and cursor required'},400);
      if(!await env.DB.prepare('SELECT user_id FROM quiz_profiles WHERE user_id=?').bind(target).first())return R({detail:'reader profile not found'},404);
      const authHeader=req.headers.get('Authorization')||'',viewer=authHeader.startsWith('Bearer ')?await quizAuthUser(req):null;
      if(viewer&&await env.DB.prepare('SELECT 1 FROM reader_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1').bind(viewer.id,target,target,viewer.id).first())return R({detail:'reader profile not found'},404);
      const rows=(await env.DB.prepare('SELECT media_type,media_id,title,cover,rating,review,spoiler,created_at,updated_at FROM reader_reviews WHERE user_id=? AND (?=0 OR updated_at<?) ORDER BY updated_at DESC,media_type,media_id LIMIT ?').bind(target,before,before,limit).all()).results;
      return R(rows.map(x=>({...x,media_id:Number(x.media_id),rating:Number(x.rating),spoiler:!!x.spoiler,created_at:Number(x.created_at),updated_at:Number(x.updated_at)})),200,viewer?'private, no-store':'public, max-age=30, s-maxage=60');
    }
    if(p.startsWith('/api/readers/')&&M==='GET'){
      const target=decodeURIComponent(p.slice('/api/readers/'.length));
      if(!target||target.length>80||target.includes('/'))return R({detail:'valid reader id required'},400);
      const authHeader=req.headers.get('Authorization')||'',viewer=authHeader.startsWith('Bearer ')?await quizAuthUser(req):null;
      if(viewer&&await env.DB.prepare('SELECT 1 FROM reader_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1').bind(viewer.id,target,target,viewer.id).first())return R({detail:'reader profile not found'},404);
      const profile=await env.DB.prepare('SELECT display_name,avatar_character_name,avatar_character_url FROM quiz_profiles WHERE user_id=?').bind(target).first();
      if(!profile)return R({detail:'reader profile not found'},404);
      const counts=await env.DB.prepare('SELECT (SELECT count(*) FROM reader_follows WHERE following_id=?) followers,(SELECT count(*) FROM reader_follows WHERE follower_id=?) following').bind(target,target).first();
      return R({user_id:target,...profile,followers:Number(counts.followers||0),following:Number(counts.following||0)},200,'private, no-store');
    }
    if(p==='/api/blocks'&&M==='GET'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to view blocked readers'},401);
      const rows=(await env.DB.prepare('SELECT b.blocked_id user_id,p.display_name,b.created_at FROM reader_blocks b LEFT JOIN quiz_profiles p ON p.user_id=b.blocked_id WHERE b.blocker_id=? ORDER BY b.created_at DESC,b.blocked_id LIMIT 500').bind(user.id).all()).results;
      return R(rows.map(x=>({...x,created_at:Number(x.created_at)})),200,'private, no-store');
    }
    if(p==='/api/blocks'&&M==='POST'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to block readers'},401);
      if(await hit(env,req,'reader_block_write',10,3600))return R({detail:'too many block changes; try again later'},429);
      const d=await body(req,1024);if(d===null)return R({detail:'too big'},413);
      const target=String(d.target_user_id||'').trim();
      if(!target||target.length>80||target===user.id)return R({detail:'valid target_user_id required'},400);
      const exists=await env.DB.prepare('SELECT user_id FROM quiz_profiles WHERE user_id=?').bind(target).first();
      if(!exists)return R({detail:'reader profile not found'},404);
      await env.DB.prepare('INSERT OR IGNORE INTO reader_blocks(blocker_id,blocked_id,created_at) VALUES(?,?,?)').bind(user.id,target,now()).run();
      await env.DB.batch([
        env.DB.prepare('DELETE FROM reader_follows WHERE follower_id=? AND following_id=?').bind(user.id,target),
        env.DB.prepare('DELETE FROM reader_follows WHERE follower_id=? AND following_id=?').bind(target,user.id)
      ]);
      return R({ok:true,blocked:true});
    }
    if(p==='/api/blocks'&&M==='DELETE'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to manage blocked readers'},401);
      if(await hit(env,req,'reader_block_write',10,3600))return R({detail:'too many block changes; try again later'},429);
      const target=String(u.searchParams.get('target_user_id')||'').trim();
      if(!target||target.length>80||target===user.id)return R({detail:'valid target_user_id required'},400);
      const result=await env.DB.prepare('DELETE FROM reader_blocks WHERE blocker_id=? AND blocked_id=?').bind(user.id,target).run();
      return R({ok:true,blocked:false,removed:Number(result.meta.changes||0)});
    }
    if(p==='/api/reports'&&M==='POST'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to report content'},401);
      if(await hit(env,req,'reader_report_write',5,3600))return R({detail:'report limit reached; try again later'},429);
      const d=await body(req,4096);if(d===null)return R({detail:'too big'},413);
      const contentType=String(d.content_type||'').toUpperCase(),target=String(d.target_user_id||'').trim(),mediaType=String(d.media_type||'').toUpperCase(),mediaId=Number(d.media_id),reason=String(d.reason||'OTHER').toUpperCase(),details=typeof d.details==='string'?d.details.trim():'';
      const reasons=new Set(['SPAM','HARASSMENT','HATE','SEXUAL_CONTENT','VIOLENCE','MISINFORMATION','OTHER']);
      if(!['PROFILE','REVIEW'].includes(contentType)||!target||target.length>80||target===user.id||!reasons.has(reason)||details.length>1000)return R({detail:'invalid report fields'},400);
      if(contentType==='PROFILE'){
        if(d.media_type!==undefined||d.media_id!==undefined)return R({detail:'profile reports do not accept media fields'},400);
        if(!await env.DB.prepare('SELECT user_id FROM quiz_profiles WHERE user_id=?').bind(target).first())return R({detail:'reported content not found'},404);
      }else{
        if(!['ANIME','MANGA'].includes(mediaType)||!Number.isSafeInteger(mediaId)||mediaId<1||mediaId>2147483647)return R({detail:'review reports require valid media_type and media_id'},400);
        const review=await env.DB.prepare('SELECT user_id FROM reader_reviews WHERE user_id=? AND media_type=? AND media_id=?').bind(target,mediaType,mediaId).first();
        if(!review)return R({detail:'reported content not found'},404);
      }
      await env.DB.prepare('INSERT OR IGNORE INTO reader_content_reports(reporter_id,target_user_id,content_type,media_type,media_id,reason,details,status,created_at) VALUES(?,?,?,?,?,?,?,?,?)').bind(user.id,target,contentType,contentType==='REVIEW'?mediaType:null,contentType==='REVIEW'?mediaId:null,reason,details,'OPEN',now()).run();
      return R({ok:true,received:true});
    }
    if(p==='/api/follows/status'&&M==='GET'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to view follow status'},401);
      const ids=String(u.searchParams.get('user_ids')||'').split(',').map(x=>x.trim()).filter(Boolean);
      if(!ids.length||ids.length>50||ids.some(x=>x.length>80||x===user.id))return R({detail:'provide 1–50 valid reader ids'},400);
      const marks=ids.map(()=>'?').join(',');
      const rows=(await env.DB.prepare('SELECT f.following_id FROM reader_follows f WHERE f.follower_id=? AND f.following_id IN ('+marks+') AND NOT EXISTS (SELECT 1 FROM reader_blocks b WHERE (b.blocker_id=? AND b.blocked_id=f.following_id) OR (b.blocker_id=f.following_id AND b.blocked_id=?))').bind(user.id,...ids,user.id,user.id).all()).results;
      return R({following_user_ids:rows.map(x=>x.following_id)},200,'private, no-store');
    }
    if(p==='/api/follows/counts'&&M==='GET'){
      const target=String(u.searchParams.get('user_id')||'').trim();
      if(!target||target.length>80)return R({detail:'user_id required'},400);
      const row=await env.DB.prepare('SELECT (SELECT count(*) FROM reader_follows WHERE following_id=?) followers,(SELECT count(*) FROM reader_follows WHERE follower_id=?) following').bind(target,target).first();
      return R({followers:Number(row.followers||0),following:Number(row.following||0)});
    }
    if(p==='/api/follows'&&M==='GET'){
      const target=String(u.searchParams.get('user_id')||'').trim(),direction=u.searchParams.get('direction')==='following'?'following':'followers';
      const before=Number(u.searchParams.get('before')||0),beforeUser=String(u.searchParams.get('before_user_id')||''),limit=Math.min(50,Math.max(1,Number(u.searchParams.get('limit'))||25));
      if(!target||target.length>80||!Number.isSafeInteger(before)||before<0)return R({detail:'valid user_id and cursor required'},400);
      const column=direction==='followers'?'following_id':'follower_id',other=direction==='followers'?'follower_id':'following_id';
      const authHeader=req.headers.get('Authorization')||'',viewer=authHeader.startsWith('Bearer ')?await quizAuthUser(req):null;
      if(viewer&&await env.DB.prepare('SELECT 1 FROM reader_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1').bind(viewer.id,target,target,viewer.id).first())return R({detail:'reader profile not found'},404);
      const visibility=viewer?` AND NOT EXISTS (SELECT 1 FROM reader_blocks b WHERE (b.blocker_id=? AND b.blocked_id=f.${other}) OR (b.blocker_id=f.${other} AND b.blocked_id=?))`:'';
      const args=[target,before,before,before,beforeUser];if(viewer)args.push(viewer.id,viewer.id);args.push(limit);
      const rows=(await env.DB.prepare(`SELECT f.${other} user_id,p.display_name,p.avatar_character_name,p.avatar_character_url,f.created_at FROM reader_follows f LEFT JOIN quiz_profiles p ON p.user_id=f.${other} WHERE f.${column}=? AND (?=0 OR f.created_at<? OR (f.created_at=? AND f.${other}>?))${visibility} ORDER BY f.created_at DESC,f.${other} LIMIT ?`).bind(...args).all()).results;
      return R(rows.map(x=>({...x,created_at:Number(x.created_at)})),200,viewer?'private, no-store':'public, max-age=30, s-maxage=60');
    }
    if(p==='/api/follows'&&M==='POST'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to follow readers'},401);
      if(await hit(env,req,'reader_follow_write',20,60))return R({detail:'slow down'},429);
      const d=await body(req,1024);if(d===null)return R({detail:'too big'},413);
      const target=String(d.target_user_id||'').trim();
      if(!target||target.length>80||target===user.id)return R({detail:'valid target_user_id required'},400);
      await ensureQuizProfile(env,user);
      const exists=await env.DB.prepare('SELECT user_id FROM quiz_profiles WHERE user_id=?').bind(target).first();
      if(!exists)return R({detail:'reader profile not found'},404);
      if(await env.DB.prepare('SELECT 1 FROM reader_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?) LIMIT 1').bind(user.id,target,target,user.id).first())return R({detail:'reader profile not found'},404);
      await env.DB.prepare('INSERT OR IGNORE INTO reader_follows(follower_id,following_id,created_at) VALUES(?,?,?)').bind(user.id,target,now()).run();
      return R({ok:true,following:true});
    }
    if(p==='/api/follows'&&M==='DELETE'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to manage follows'},401);
      if(await hit(env,req,'reader_follow_write',20,60))return R({detail:'slow down'},429);
      const target=String(u.searchParams.get('target_user_id')||'').trim();
      if(!target||target.length>80||target===user.id)return R({detail:'valid target_user_id required'},400);
      const result=await env.DB.prepare('DELETE FROM reader_follows WHERE follower_id=? AND following_id=?').bind(user.id,target).run();
      return R({ok:true,following:false,removed:Number(result.meta.changes||0)});
    }
    if(p==='/api/social/feed'&&M==='GET'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to view reader activity'},401);
      if(await hit(env,req,'reader_social_feed',60,60))return R({detail:'slow down'},429);
      const before=Number(u.searchParams.get('before')||0),limit=Math.min(50,Math.max(1,Number(u.searchParams.get('limit'))||25));
      if(!Number.isSafeInteger(before)||before<0)return R({detail:'valid cursor required'},400);
      const rows=(await env.DB.prepare('SELECT r.user_id,p.display_name,r.media_type,r.media_id,r.title,r.cover,r.rating,r.review,r.spoiler,r.created_at,r.updated_at FROM reader_follows f JOIN reader_reviews r ON r.user_id=f.following_id LEFT JOIN quiz_profiles p ON p.user_id=r.user_id WHERE f.follower_id=? AND (?=0 OR r.updated_at<?) AND NOT EXISTS (SELECT 1 FROM reader_blocks b WHERE (b.blocker_id=? AND b.blocked_id=r.user_id) OR (b.blocker_id=r.user_id AND b.blocked_id=?)) ORDER BY r.updated_at DESC,r.media_type,r.media_id LIMIT ?').bind(user.id,before,before,user.id,user.id,limit).all()).results;
      return R(rows.map(x=>({...x,media_id:Number(x.media_id),rating:Number(x.rating),spoiler:!!x.spoiler,created_at:Number(x.created_at),updated_at:Number(x.updated_at)})),200,'private, no-store');
    }
    if(p==='/api/reviews'&&M==='GET'){
      const type=String(u.searchParams.get('type')||'').toUpperCase(),mediaId=Number(u.searchParams.get('media_id'));
      if(!['ANIME','MANGA'].includes(type)||!Number.isSafeInteger(mediaId)||mediaId<1||mediaId>2147483647)return R({detail:'valid type and media_id required'},400);
      const authHeader=req.headers.get('Authorization')||'',viewer=authHeader.startsWith('Bearer ')?await quizAuthUser(req):null;
      const visibility=viewer?' AND NOT EXISTS (SELECT 1 FROM reader_blocks b WHERE (b.blocker_id=? AND b.blocked_id=r.user_id) OR (b.blocker_id=r.user_id AND b.blocked_id=?))':'';
      const binds=viewer?[type,mediaId,viewer.id,viewer.id]:[type,mediaId];
      const summary=await env.DB.prepare('SELECT count(*) review_count,round(avg(r.rating),2) average_rating FROM reader_reviews r WHERE r.media_type=? AND r.media_id=?'+visibility).bind(...binds).first();
      const rows=(await env.DB.prepare('SELECT r.user_id,r.rating,r.review,r.spoiler,r.created_at,r.updated_at,p.display_name,p.avatar_character_name,p.avatar_character_url FROM reader_reviews r LEFT JOIN quiz_profiles p ON p.user_id=r.user_id WHERE r.media_type=? AND r.media_id=?'+visibility+' ORDER BY r.updated_at DESC,r.user_id LIMIT 50').bind(...binds).all()).results;
      const mine=viewer?await env.DB.prepare('SELECT rating,review,spoiler,created_at,updated_at FROM reader_reviews WHERE user_id=? AND media_type=? AND media_id=?').bind(viewer.id,type,mediaId).first():null;
      return R({review_count:Number(summary.review_count||0),average_rating:summary.average_rating===null?null:Number(summary.average_rating),my_review:mine?{...mine,spoiler:!!mine.spoiler,created_at:Number(mine.created_at),updated_at:Number(mine.updated_at)}:null,reviews:rows.map(x=>({...x,spoiler:!!x.spoiler,created_at:Number(x.created_at),updated_at:Number(x.updated_at)}))},200,viewer?'private, no-store':'public, max-age=30, s-maxage=60');
    }
    if(p==='/api/reviews'&&M==='POST'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to publish a review'},401);
      if(await hit(env,req,'reader_review_write',5,60))return R({detail:'slow down'},429);
      const d=await body(req,8192);if(d===null)return R({detail:'too big'},413);
      const type=String(d.type||'').toUpperCase(),mediaId=Number(d.media_id),title=typeof d.title==='string'?d.title.trim():'',cover=typeof d.cover==='string'?d.cover.trim():'',rating=Number(d.rating),review=typeof d.review==='string'?d.review.trim():'',spoiler=d.spoiler===true;
      if(!['ANIME','MANGA'].includes(type)||!Number.isSafeInteger(mediaId)||mediaId<1||mediaId>2147483647||!title||title.length>240||!Number.isInteger(rating)||rating<1||rating>10||review.length>2000||(d.spoiler!==undefined&&typeof d.spoiler!=='boolean')||cover.length>2048)return R({detail:'invalid review fields'},400);
      if(cover){let parsed;try{parsed=new URL(cover)}catch{return R({detail:'invalid cover URL'},400)}if(parsed.protocol!=='https:'||!/(^|\.)anilist\.co$/i.test(parsed.hostname)||parsed.username||parsed.password)return R({detail:'cover must use HTTPS AniList image URL'},400)}
      await ensureQuizProfile(env,user);
      const timestamp=now();
      await env.DB.prepare('INSERT INTO reader_reviews(user_id,media_type,media_id,title,cover,rating,review,spoiler,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,media_type,media_id) DO UPDATE SET title=excluded.title,cover=excluded.cover,rating=excluded.rating,review=excluded.review,spoiler=excluded.spoiler,updated_at=excluded.updated_at').bind(user.id,type,mediaId,title,cover,rating,review,spoiler?1:0,timestamp,timestamp).run();
      return R({ok:true,updated_at:timestamp});
    }
    if(p==='/api/reviews'&&M==='DELETE'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to remove your review'},401);
      const type=String(u.searchParams.get('type')||'').toUpperCase(),mediaId=Number(u.searchParams.get('media_id'));
      if(!['ANIME','MANGA'].includes(type)||!Number.isSafeInteger(mediaId)||mediaId<1)return R({detail:'valid type and media_id required'},400);
      const result=await env.DB.prepare('DELETE FROM reader_reviews WHERE user_id=? AND media_type=? AND media_id=?').bind(user.id,type,mediaId).run();
      return R({ok:true,removed:Number(result.meta.changes||0)});
    }
    if(p==='/api/watchlist'&&M==='GET'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to sync your anime watchlist'},401);
      if(await hit(env,req,'reader_watchlist_read',30,60))return R({detail:'slow down'},429);
      const rows=(await env.DB.prepare('SELECT anime_id,title,cover,status,rating,note,is_deleted,updated_at FROM reader_anime_watchlist WHERE user_id=? ORDER BY updated_at DESC LIMIT 1500').bind(user.id).all()).results;
      return R(rows.map(x=>({id:Number(x.anime_id),title:x.title,cover:x.cover,status:x.status,rating:Number(x.rating),note:x.note,isDeleted:!!x.is_deleted,updatedAt:new Date(Number(x.updated_at)).toISOString()})));
    }
    if(p==='/api/watchlist'&&M==='POST'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to sync your anime watchlist'},401);
      if(await hit(env,req,'reader_watchlist_write',40,60))return R({detail:'too many sync batches; try again shortly'},429);
      const d=await body(req,256*1024);if(d===null)return R({detail:'too big'},413);
      if(!Array.isArray(d.items)||d.items.length<1||d.items.length>50)return R({detail:'send between 1 and 50 anime per batch'},400);
      const statuses=new Set(['Plan to watch','Watching','Completed','On hold','Dropped']),seen=new Set(),items=[];
      for(const item of d.items){
        if(!item||typeof item!=='object'||Array.isArray(item))return R({detail:'invalid anime item'},400);
        const id=Number(item.id),title=typeof item.title==='string'?item.title.trim():'',status=typeof item.status==='string'?item.status:'',rating=item.rating===undefined?0:item.rating,note=item.note===undefined?'':item.note,cover=item.cover===undefined?'':item.cover,isDeleted=item.isDeleted===true;
        if(!Number.isSafeInteger(id)||id<1||id>2147483647||!title||title.length>240||!statuses.has(status)||!Number.isInteger(rating)||rating<0||rating>10||typeof note!=='string'||note.length>500||typeof cover!=='string'||cover.length>2048||(item.isDeleted!==undefined&&typeof item.isDeleted!=='boolean'))return R({detail:'invalid anime item fields'},400);
        
        if(cover){let parsed;try{parsed=new URL(cover)}catch{return R({detail:'invalid anime cover URL'},400)}if(parsed.protocol!=='https:'||!/(^|\.)anilist\.co$/i.test(parsed.hostname)||parsed.username||parsed.password)return R({detail:'anime covers must use HTTPS AniList image URLs'},400)}
        if(seen.has(id))return R({detail:'duplicate anime ID in batch'},400);seen.add(id);
        const hasUpdated=item.updatedAt!==undefined,parsedDate=typeof item.updatedAt==='string'?Date.parse(item.updatedAt):NaN;
        if(hasUpdated&&!Number.isFinite(parsedDate))return R({detail:'invalid updated date'},400);
        const updatedAt=hasUpdated?parsedDate:Date.now();
        if(updatedAt<946684800000||updatedAt>Date.now()+86400000)return R({detail:'invalid updated date'},400);
        items.push({id,title,cover,status,rating,note,isDeleted:isDeleted?1:0,updatedAt});
      }
      const ids=JSON.stringify(items.map(x=>x.id));
      const current=await env.DB.prepare('SELECT count(*) n FROM reader_anime_watchlist WHERE user_id=? AND is_deleted=0').bind(user.id).first();
      const activePresent=await env.DB.prepare('SELECT count(*) n FROM reader_anime_watchlist WHERE user_id=? AND is_deleted=0 AND anime_id IN (SELECT value FROM json_each(?))').bind(user.id,ids).first();
      const total=await env.DB.prepare('SELECT count(*) n FROM reader_anime_watchlist WHERE user_id=?').bind(user.id).first();
      const totalPresent=await env.DB.prepare('SELECT count(*) n FROM reader_anime_watchlist WHERE user_id=? AND anime_id IN (SELECT value FROM json_each(?))').bind(user.id,ids).first();
      const newActive=items.filter(x=>!x.isDeleted).length-Number(activePresent?.n||0);
      if(Number(current?.n||0)+newActive>500)return R({detail:'your account watchlist is limited to 500 active anime'},409);
      if(Number(total?.n||0)+items.length-Number(totalPresent?.n||0)>1500)return R({detail:'your account watchlist history is limited to 1,500 anime records'},409);
      const statements=items.map(item=>env.DB.prepare('INSERT INTO reader_anime_watchlist(user_id,anime_id,title,cover,status,rating,note,is_deleted,updated_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id,anime_id) DO UPDATE SET title=excluded.title,cover=excluded.cover,status=excluded.status,rating=excluded.rating,note=excluded.note,is_deleted=excluded.is_deleted,updated_at=excluded.updated_at WHERE excluded.updated_at>=reader_anime_watchlist.updated_at').bind(user.id,item.id,item.title,item.cover,item.status,item.rating,item.note,item.isDeleted,item.updatedAt));
      await env.DB.batch(statements);
      return R({ok:true,received:items.length});
    }
    if(p==='/api/watchlist'&&M==='DELETE'){
      const user=await quizAuthUser(req);if(!user)return R({detail:'sign in to sync your anime watchlist'},401);
      if(await hit(env,req,'reader_watchlist_delete',30,60))return R({detail:'slow down'},429);
      if(u.searchParams.get('clear')!=='1')return R({detail:'clear=1 is required to clear the account watchlist'},400);
      const result=await env.DB.prepare('DELETE FROM reader_anime_watchlist WHERE user_id=?').bind(user.id).run();
      return R({ok:true,removed:Number(result.meta.changes||0)});
    }
    if(p==='/api/community/integrations'&&M==='GET')return R((await env.DB.prepare('SELECT id,platform,title,description,join_url,embed_url,section,is_featured FROM community_integrations WHERE is_active=1 ORDER BY sort_order,id').all()).results,'200','public, max-age=60, s-maxage=120');
    if(p==='/api/poll'&&M==='GET')return R(await activePoll(env));
    if(p==='/api/polls/history'&&M==='GET')return R(await publicPollHistory(env));
    if(p==='/api/poll/vote'&&M==='POST'){
      const d=await body(req,LIM.vote);if(d===null)return R({detail:'too big'},413);
      const pollId=intOrNull(d.poll_id),optionId=intOrNull(d.option_id);
      if(!Number.isInteger(pollId)||!Number.isInteger(optionId))return R({detail:'poll_id and option_id must be positive whole numbers'},400);
      const t=now(),active=await env.DB.prepare("SELECT id FROM polls WHERE id=? AND starts_at<=? AND ends_at>? AND status NOT IN ('draft','closed','archived')").bind(pollId,t,t).first();
      if(!active)return R({detail:'poll is not active'},409);
      const option=await env.DB.prepare('SELECT id FROM poll_options WHERE id=? AND poll_id=?').bind(optionId,pollId).first();
      if(!option)return R({detail:'unknown option'},404);
      if(await hit(env,req,'vote',3,60))return R({detail:'slow down'},429);
      const voteAt=now();
      const r=await env.DB.prepare("UPDATE poll_options SET votes=votes+1 WHERE id=? AND poll_id=? AND EXISTS(SELECT 1 FROM polls WHERE id=? AND starts_at<=? AND ends_at>? AND status NOT IN ('draft','closed','archived'))").bind(optionId,pollId,pollId,voteAt,voteAt).run();
      if(!r.meta.changes){
        const recheckAt=now(),stillActive=await env.DB.prepare("SELECT id FROM polls WHERE id=? AND starts_at<=? AND ends_at>? AND status NOT IN ('draft','closed','archived')").bind(pollId,recheckAt,recheckAt).first();
        return stillActive?R({detail:'unknown option'},404):R({detail:'poll is not active'},409);
      }
      return R(await activePoll(env));
    }
    if(p==='/api/articles'){
      if(M==='GET')return R((await env.DB.prepare('select id,kind,title,anime_id,created,substr(body,1,160) excerpt,(select count(*) from comments where article_id=articles.id) comments from articles order by id desc limit 200').all()).results);
      if(M==='POST'){
        return R({detail:'publishing is available only through the private Studio'},403);
      }
    }
    if(m=p.match(/^\/api\/articles\/(\d+)$/)){
      const id=+m[1];
      if(M==='GET'){const r=await env.DB.prepare('select id,kind,title,body,anime_id,created,(select count(*) from comments where article_id=articles.id) comments from articles where id=?').bind(id).first();return r?R(r):R({detail:'not found'},404)}
      if(M==='DELETE'){
        return R({detail:'article management is available only through the private Studio'},403);
      }
    }
    if(m=p.match(/^\/api\/articles\/(\d+)\/comments$/)){
      const id=+m[1];
      if(M==='GET'){ // newest first; ?limit= (1-200, default 200) and ?before=<comment id> page backwards
        const lim=Math.min(200,Math.max(1,parseInt(u.searchParams.get('limit'))||200)),bf=parseInt(u.searchParams.get('before'))||0;
        const q=bf?env.DB.prepare('select id,name,text,created from comments where article_id=? and id<? order by id desc limit ?').bind(id,bf,lim):env.DB.prepare('select id,name,text,created from comments where article_id=? order by id desc limit ?').bind(id,lim);
        return R((await q.all()).results);
      }
      if(M==='POST'){
        const d=await body(req,LIM.comment);if(d===null)return R({detail:'too big'},413);
        const name=String(d.name||'').trim().slice(0,40),text=String(d.text||'').trim().slice(0,1000);
        if(!name||!text)return R({detail:'name and text needed'},400);
        const article=await env.DB.prepare('SELECT id FROM articles WHERE id=?').bind(id).first();
        if(!article)return R({detail:'not found'},404);
        if(await hit(env,req,'comment',5,60))return R({detail:'slow down'},429);
        const r=await env.DB.prepare('insert into comments(article_id,name,text) select ?1,?2,?3 where exists(select 1 from articles where id=?1)').bind(id,name,text).run();
        return r.meta.changes?R({ok:1}):R({detail:'not found'},404);
      }
    }
    return R({detail:'not found'},404);
  }catch(e){console.error('worker error:',e&&e.message);return R({detail:'server error'},500)}
}};
