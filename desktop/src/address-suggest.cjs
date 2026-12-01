"use strict";
const {httpURL,address}=require("./core.cjs");
const DEFAULT="https://www.google.com/search?q=";
function fold(value){return String(value||"").toLocaleLowerCase().normalize("NFD").replace(/\p{M}/gu,"").replace(/ł/g,"l");}
function suggestions(value,bookmarks=[],history=[],engine=DEFAULT){
  const query=String(value||"").trim();if(!query||query.length>512)return [];
  const target=address(query,engine);if(!target)return [];
  const q=fold(query).replace(/^https?:\/\//,"").replace(/^www\./,"");
  const results=[{kind:target===engine+encodeURIComponent(query)?"search":"url",title:query,url:target}];
  const found=new Map();
  for(const [kind,rows] of [["bookmark",bookmarks],["history",history]]){
    for(const row of Array.isArray(rows)?rows:[]){
      const url=httpURL(row?.url);if(!url||url===target||found.has(url))continue;
      const title=String(row.title||new URL(url).hostname).slice(0,240),u=fold(url).replace(/^https?:\/\//,"").replace(/^www\./,""),t=fold(title);
      const score=u.startsWith(q)?0:t.startsWith(q)?1:u.includes(q)?2:t.includes(q)?3:99;
      if(score===99)continue;
      found.set(url,{kind,title,url,score});
    }
  }
  for(const {score,...row} of [...found.values()].sort((a,b)=>a.score-b.score).slice(0,6))results.push(row);
  return results;
}
module.exports={suggestions};
