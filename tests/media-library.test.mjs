import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const media = fs.readFileSync(new URL('../site/media/index.html', import.meta.url), 'utf8');
const library = fs.readFileSync(new URL('../site/library/index.html', import.meta.url), 'utf8');
const save = fs.readFileSync(new URL('../site/save-article.js', import.meta.url), 'utf8');
const index = fs.readFileSync(new URL('../site/index.html', import.meta.url), 'utf8');
const renderer = fs.readFileSync(new URL('../scripts/render_publication.py', import.meta.url), 'utf8');
const privacy = fs.readFileSync(new URL('../site/privacy.html', import.meta.url), 'utf8');
const sitemap = fs.readFileSync(new URL('../site/sitemap.xml', import.meta.url), 'utf8');

const start = media.indexOf('function safeEmbed(provider,raw)');
const end = media.indexOf('function loadPlayer()', start);
assert.ok(start >= 0 && end > start);
const context = { URL, location: { hostname: 'mukeshfiroda01.github.io' } };
vm.runInNewContext(media.slice(start, end) + '\nglobalThis.safeEmbed = safeEmbed;', context);

test('Media Hub embeds only supported HTTPS providers and canonical player URLs', () => {
  assert.equal(context.safeEmbed('youtube','https://youtu.be/dQw4w9WgXcQ'),'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
  assert.equal(context.safeEmbed('spotify','https://open.spotify.com/track/123ABC'),'https://open.spotify.com/embed/track/123ABC');
  assert.match(context.safeEmbed('soundcloud','https://soundcloud.com/artist/track'),/^https:\/\/w\.soundcloud\.com\/player/);
  assert.match(context.safeEmbed('twitch','https://twitch.tv/example'),/^https:\/\/player\.twitch\.tv/);
  assert.equal(context.safeEmbed('youtube','https://evil.example/watch?v=dQw4w9WgXcQ'),null);
  assert.equal(context.safeEmbed('youtube','http://youtube.com/watch?v=dQw4w9WgXcQ'),null);
  assert.equal(context.safeEmbed('youtube','https://user:pass@youtube.com/watch?v=dQw4w9WgXcQ'),null);
  assert.equal(context.safeEmbed('youtube','https://youtube.com/watch?v=short'),null);
});

test('Media Hub waits for an explicit click and never auto-embeds arbitrary URLs', () => {
  assert.match(media,/id="play"/);
  assert.match(media,/addEventListener\('click',loadPlayer\)/);
  assert.match(media,/frame\.loading='lazy'/);
  assert.match(media,/frame\.referrerPolicy='strict-origin-when-cross-origin'/);
  assert.match(media,/if\(!raw\|\|raw\.length>2048\)return null/);
  assert.match(media,/\.slice\(0,500\)/);
  assert.match(media,/localStorage\.setItem\(KEY,JSON\.stringify\(list\.slice\(0,500\)\)\)/);
  assert.doesNotMatch(media,/fetch\(/);
});

test('My Library is browser-local, bounded, exportable and safe for external links', () => {
  assert.match(library,/marimoblog\.reader-library\.v1/);
  assert.match(library,/f\.size>1024\*1024/);
  assert.match(library,/slice\(0,500\)/);
  assert.match(library,/target='_blank'/);
  assert.match(library,/rel='noopener noreferrer'/);
  assert.match(library,/u\.protocol==='https:'/);
  assert.doesNotMatch(library,/fetch\(|supabase|NX_API/);
});

test('Article save buttons use delegated events and only same-origin HTTPS URLs', () => {
  assert.match(save,/document\.addEventListener\('click'/);
  assert.match(save,/target\.origin!==location\.origin/);
  assert.match(save,/target\.protocol!=='https:'/);
  assert.match(save,/slice\(0,500\)/);
  assert.match(index,/data-save-article/);
  assert.match(renderer,/data-save-article/);
});

test('Media Hub and My Library are discoverable and described in the privacy notice', () => {
  assert.match(index,/href="media\/">Media Hub/);
  assert.match(index,/href="library\/">My Library/);
  assert.match(privacy,/[Ii]tems saved to My Library/);
  assert.match(privacy,/browser then connects directly to that provider/);
  assert.match(sitemap,/\/media\//);
  assert.match(sitemap,/\/library\//);
  assert.match(renderer,/"media\/", "library\/"/);
});

function makeSaveHarness(initial='[]') {
  let handler;
  const values=new Map([['marimoblog.reader-library.v1',initial]]);
  const button={dataset:{title:'Example article',url:'articles/1/'},textContent:'Save to My Library',attributes:{},setAttribute(k,v){this.attributes[k]=v}};
  const context={
    URL,Date,
    location:{href:'https://example.test/marimoblog/',origin:'https://example.test'},
    document:{addEventListener(type,fn){assert.equal(type,'click');handler=fn}},
    localStorage:{getItem(k){return values.get(k)??null},setItem(k,v){values.set(k,v)}}
  };
  vm.runInNewContext(save,context);
  return {button,values,click(){handler({target:{closest(selector){return selector==='[data-save-article]'?button:null}}})}};
}

test('Save-to-Library stores one same-origin article and is idempotent',()=>{
  const h=makeSaveHarness();
  h.click();
  let items=JSON.parse(h.values.get('marimoblog.reader-library.v1'));
  assert.equal(items.length,1);
  assert.equal(items[0].url,'https://example.test/marimoblog/articles/1/');
  assert.equal(items[0].provider,'article');
  assert.equal(h.button.attributes['aria-pressed'],'true');
  h.click();
  items=JSON.parse(h.values.get('marimoblog.reader-library.v1'));
  assert.equal(items.length,1);
  assert.equal(h.button.textContent,'Saved in My Library');
});

test('Save-to-Library rejects cross-origin and non-HTTPS targets',()=>{
  const h=makeSaveHarness();
  h.button.dataset.url='https://attacker.example/collect';
  h.click();
  assert.equal(JSON.parse(h.values.get('marimoblog.reader-library.v1')).length,0);
  assert.equal(h.button.textContent,'Unable to save this article');
  h.button.dataset.url='http://example.test/article';
  h.click();
  assert.equal(JSON.parse(h.values.get('marimoblog.reader-library.v1')).length,0);
});

test('Save-to-Library bounds the list and filters malformed stored records',()=>{
  const initial=JSON.stringify([
    {title:'bad provider',url:'https://example.test/bad',provider:'unknown'},
    {title:'valid existing',url:'https://example.test/existing',provider:'article'}
  ]);
  const h=makeSaveHarness(initial);
  h.button.dataset.url='articles/new/';
  h.click();
  const items=JSON.parse(h.values.get('marimoblog.reader-library.v1'));
  assert.equal(items.length,2);
  assert.equal(items[0].url,'https://example.test/marimoblog/articles/new/');
  assert.equal(items[1].url,'https://example.test/existing');
  const full=Array.from({length:500},(_,i)=>({title:'Article '+i,url:'https://example.test/a/'+i,provider:'article'}));
  const capped=makeSaveHarness(JSON.stringify(full));
  capped.button.dataset.url='articles/new/';
  capped.click();
  const after=JSON.parse(capped.values.get('marimoblog.reader-library.v1'));
  assert.equal(after.length,500);
  assert.equal(after[0].url,'https://example.test/marimoblog/articles/new/');
});

function makeMediaHarness(initial='[]') {
  const handlers={};
  const values=new Map([['marimoblog.reader-library.v1',initial]]);
  const elements={
    menuToggle:{
      attributes:{'aria-expanded':'false'},
      addEventListener(type,fn){handlers.menu=fn},
      setAttribute(name,value){this.attributes[name]=value},
      getAttribute(name){return this.attributes[name]},
      focus(){}
    },
    primaryNav:{hidden:true,addEventListener(type,fn){handlers.nav=fn}},
    provider:{value:'youtube'},
    'media-url':{value:'https://youtu.be/dQw4w9WgXcQ'},
    'media-title':{value:'Saved test video'},
    status:{textContent:''},
    player:{replaceChildren(){},append(){}},
    play:{addEventListener(type,fn){handlers.play=fn}},
    save:{addEventListener(type,fn){handlers.save=fn}}
  };
  const context={
    URL,Date,
    location:{hostname:'mukeshfiroda01.github.io'},
    document:{getElementById(id){return elements[id]},createElement(){return {}},addEventListener(){}},
    localStorage:{getItem(k){return values.get(k)??null},setItem(k,v){values.set(k,v)}}
  };
  const start=media.indexOf('<script>');
  const end=media.indexOf('</script>',start);
  assert.ok(start>=0&&end>start);
  vm.runInNewContext(media.slice(start+8,end),context);
  return {elements,values,save(){handlers.save()}};
}

test('Media Hub filters malformed local records and caps saves at 500',()=>{
  const malformed=makeMediaHarness(JSON.stringify([
    {title:'bad provider',url:'https://example.test/bad',provider:'unknown'},
    {title:'valid existing',url:'https://example.test/existing',provider:'article'}
  ]));
  malformed.save();
  let items=JSON.parse(malformed.values.get('marimoblog.reader-library.v1'));
  assert.equal(items.length,2);
  assert.equal(items[0].url,'https://youtu.be/dQw4w9WgXcQ');
  assert.equal(items[1].url,'https://example.test/existing');

  const full=Array.from({length:500},(_,i)=>({title:'Saved '+i,url:'https://example.test/'+i,provider:'article'}));
  const capped=makeMediaHarness(JSON.stringify(full));
  capped.save();
  items=JSON.parse(capped.values.get('marimoblog.reader-library.v1'));
  assert.equal(items.length,500);
  assert.equal(items[0].url,'https://youtu.be/dQw4w9WgXcQ');
  assert.equal(items[0].provider,'youtube');
});
