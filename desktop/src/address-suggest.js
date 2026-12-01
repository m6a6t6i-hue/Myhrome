"use strict";
const root=document.getElementById("results"),symbols={search:"⌕",url:"↗",history:"◷",bookmark:"☆"};
window.suggestions.on(m=>{
  document.documentElement.dataset.browserTheme=m.theme;
  root.replaceChildren();
  for(const [i,row] of m.rows.entries()){
    const b=document.createElement("button");b.type="button";b.className="suggest-row";b.setAttribute("role","option");b.setAttribute("aria-selected",String(i===m.index));
    const icon=document.createElement("span");icon.className="suggest-icon";icon.textContent=symbols[row.kind]||"↗";
    const copy=document.createElement("span");copy.className="suggest-copy";
    const title=document.createElement("strong"),sub=document.createElement("small");title.textContent=row.title;sub.textContent=row.kind==="search"?m.labels.search:row.url;
    copy.append(title,sub);b.append(icon,copy);b.addEventListener("pointerdown",e=>{if(e.button===0){e.preventDefault();window.suggestions.pick(i);}});b.addEventListener("click",e=>{if(e.detail===0)window.suggestions.pick(i);});root.append(b);
  }
});
