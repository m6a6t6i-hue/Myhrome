'use strict';
const $=id=>document.getElementById(id);
let cancel=0;
function palette(p){for(const [k,v] of Object.entries(p||{}))if(/^#[0-9a-f]{6}$/i.test(v))document.documentElement.style.setProperty('--'+(k==='onAccent'?'on-accent':k),v);}
window.appDialog.theme(palette);
window.appDialog.data(m=>{
 palette(m.theme);cancel=m.cancel;
 $('title').textContent=m.title;$('message').textContent=m.message;$('detail').textContent=m.detail;$('detail').hidden=!m.detail;
 $('close').setAttribute('aria-label',m.buttons[cancel]||'Close');
 const a=$('actions');a.replaceChildren();a.classList.toggle('many',m.buttons.length>3);
 m.buttons.forEach((text,i)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.dataset.response=String(i);if(m.buttons.length===1||m.buttons.length===2&&i!==cancel||m.defaultId!==cancel&&i===m.defaultId)b.className='primary';b.onclick=()=>window.appDialog.reply(i);a.append(b);});
 a.children[m.defaultId]?.focus();
});
$('close').onclick=()=>window.appDialog.reply(cancel);
