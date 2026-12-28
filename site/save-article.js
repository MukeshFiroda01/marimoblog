(()=> {
  const KEY='marimoblog.reader-library.v1';
  const valid=item=>{
    if(!item||typeof item!=='object'||typeof item.url!=='string'||item.url.length>2048||!['youtube','spotify','soundcloud','twitch','article','external'].includes(item.provider))return false;
    try{const url=new URL(item.url);return url.protocol==='https:'&&!!url.hostname&&!url.username&&!url.password&&typeof item.title==='string'&&item.title.length<=240}catch{return false}
  };
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-save-article]');
    if(!button)return;
    let url;
    try{
      const target=new URL(button.dataset.url||location.href,location.href);
      if(target.protocol!=='https:'||target.origin!==location.origin||target.username||target.password)throw new Error('Invalid article URL');
      url=target.href;
    }catch{
      button.textContent='Unable to save this article';
      return;
    }
    const title=String(button.dataset.title||'Saved article').trim().slice(0,240)||'Saved article';
    try{
      const raw=JSON.parse(localStorage.getItem(KEY)||'[]');
      const list=Array.isArray(raw)?raw.filter(valid):[];
      if(list.some(item=>item.url===url)){
        button.textContent='Saved in My Library';
        button.setAttribute('aria-pressed','true');
        return;
      }
      list.unshift({title,url,provider:'article',savedAt:new Date().toISOString()});
      localStorage.setItem(KEY,JSON.stringify(list.slice(0,500)));
      button.textContent='Saved in My Library';
      button.setAttribute('aria-pressed','true');
    }catch{
      button.textContent='Browser storage unavailable';
    }
  });
})();
