"use strict";
const crypto=require("node:crypto"),pairing=require("./pairing.cjs"),status=require("./sync-status.cjs"),bookmarks=require("./auto-sync.cjs"),history=require("./auto-history.cjs");
const scopes=[bookmarks.scope,history.scope];
function token(p){return crypto.createHmac("sha256",Buffer.from(p.secret,"hex")).update("myhrome-device-center:"+p.id).digest("hex");}
function view(p,enabled,received,conflicts){return {id:p.id,name:p.name,token:token(p),conflicts:conflicts.filter(c=>c.peer===p.id).length,scopes:scopes.map(scope=>({kind:scope.kind,granted:pairing.allows(p,scope),local:pairing.autoAllows(p,scope),global:enabled(scope),last:pairing.allows(p,scope)?status.last(received,p,scope):0}))};}
function match(p,request){return !!p&&request?.id===p.id&&pairing.verify(request.token,token(p));}
function scope(kind){return scopes.find(c=>c.kind===kind);}
module.exports={view,match,scope};
