(()=> {
const KEY='marimoblog.reader-library.v1';
document.querySelectorAll('[data-save-article]').forEach(button=>{
 button.addEventListener('click',()=>{
  const item={title:button.dataset.title||'Saved article',url:button.dataset.url,provider:'article',savedAt:new Date().toISOString()};
  try{
   const current=JSON.parse(localStorage.getItem(KEY)||'[]');
   const list=Array.isArray(current)?current:[];
   if(list.some(entry=>entry&&entry.url===item.url)){button.textContent='Saved in My Library';return}
   list.unshift(item);localStorage.setItem(KEY,JSON.stringify(list));
   button.textContent='Saved in My Library';
  }catch{button.textContent='Browser storage unavailable'}
 });
});
})();
