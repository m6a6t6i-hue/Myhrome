"use strict";
const {originOf}=require("./security-boundaries.cjs");
function tlsFailure(code){return Number.isInteger(code)&&((code<=-200&&code>=-299)||[-107,-113,-117,-122,-126,-129].includes(code));}
function plainLabel(value){return typeof value==="string"?value.replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g," ").trim().slice(0,180):"";}
function accountsFor(details,url){
 const origin=originOf(url);if(!origin||!origin.startsWith("https://")||!Array.isArray(details?.accounts)||details.accounts.length>100)return [];
 const seen=new Set(),out=[];
 for(const a of details.accounts){
  if(typeof a?.credentialId!=="string"||!a.credentialId||a.credentialId.length>4096||seen.has(a.credentialId))continue;
  seen.add(a.credentialId);const name=plainLabel(a.name),display=plainLabel(a.displayName);
  out.push({id:a.credentialId,label:[display,name&&name!==display?name:""].filter(Boolean).join(" — ")});
 }
 return out;
}
const {isGoogleSignIn}=require("./google-signin-policy.cjs");
module.exports={tlsFailure,plainLabel,accountsFor,isGoogleSignIn};
