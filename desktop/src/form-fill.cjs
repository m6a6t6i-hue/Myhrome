"use strict";
// Called only by trusted browser UI after explicit consent. No secrets returned to a page.
function fillForm(expected,profile){
 if(window.top!==window||location.protocol!=="https:"||location.href!==expected||!profile||document.visibilityState==="hidden")return 0;
 const allowed=new Set(["name","given-name","family-name","email","tel","organization","street-address","address-line1","address-line2","address-level1","address-level2","postal-code","country-name"]);
 const matches=[];
 for(const el of document.querySelectorAll("input[autocomplete],textarea[autocomplete]")){
  if(el.disabled||el.readOnly||el.value!==""||el.closest("[hidden],[inert],[aria-hidden=true]"))continue;
  if(el.tagName==="INPUT"&&!["text","email","tel"].includes(el.type))continue;
  const key=(el.getAttribute("autocomplete")||"").trim().toLowerCase().split(/\s+/).pop();
  if(!allowed.has(key)||typeof profile[key]!=="string"||!profile[key]||profile[key].length>512)continue;
  const form=el.form;if(!form)continue;
  try{if(new URL(form.action,location.href).origin!==location.origin)continue;}catch{continue;}
  const rect=el.getBoundingClientRect();
  if(rect.width<2||rect.height<2||rect.bottom<=0||rect.right<=0||rect.top>=innerHeight||rect.left>=innerWidth)continue;
  let visible=true;
  for(let n=el;n;n=n.parentElement){const css=getComputedStyle(n);if(css.display==="none"||css.visibility!=="visible"||Number(css.opacity)<=0.01){visible=false;break;}}
  if(!visible)continue;
  matches.push({el,key,form});
 }
 const focused=document.activeElement?.form,forms=new Set(matches.map(m=>m.form));
 const target=focused&&forms.has(focused)?focused:forms.size===1?[...forms][0]:null;
 if(!target)return 0;
 let count=0;
 for(const {el,key,form} of matches){
  if(form!==target||!el.isConnected||el.form!==target||el.value!==""||el.disabled||el.readOnly||location.href!==expected)continue;
  try{if(new URL(form.action,location.href).origin!==location.origin)continue;}catch{continue;}
  if(el.maxLength>=0&&profile[key].length>el.maxLength)continue;
  const proto=el.tagName==="TEXTAREA"?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
  const setter=Object.getOwnPropertyDescriptor(proto,"value")?.set;
  if(!setter)continue;setter.call(el,profile[key]);
  el.dispatchEvent(new Event("input",{bubbles:true}));count++;
 }
 return count;
}
module.exports={fillForm};
