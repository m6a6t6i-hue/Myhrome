"use strict";
const MAX=4*1024*1024,LIMIT=2000;
function rows(text){
 if(typeof text!=="string"||Buffer.byteLength(text,"utf8")>MAX)throw Error("Invalid CSV");
 text=text.replace(/^\uFEFF/,"");let result=[],row=[],field="",quoted=false,after=false;
 const cell=()=>{row.push(field);field="";after=false;if(row.length>64)throw Error("Invalid CSV");};
 const line=()=>{cell();if(row.some(x=>x!==""))result.push(row);row=[];if(result.length>10001)throw Error("Too many rows");};
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;after=true;}}else field+=c;}
 else if(c===",")cell();else if(c==="\r"||c==="\n"){if(c==="\r"&&text[i+1]==="\n")i++;line();}
 else if(c==='"'&&!field&&!after)quoted=true;else{if(after||c==='"')throw Error("Invalid CSV");field+=c;}}
 if(quoted)throw Error("Invalid CSV");if(field||row.length||after)line();return result;
}
function parse(text){
 const all=rows(text),h=(all.shift()||[]).map(x=>x.trim().toLowerCase()),u=h.indexOf("url"),n=h.indexOf("username"),p=h.indexOf("password");
 if(u<0||n<0||p<0)throw Error("Invalid CSV");
 const items=[];let skipped=0;
 for(const r of all){try{const raw=(r[u]||"").trim(),url=new URL(raw),username=r[n]??"",password=r[p]??"";
 if(url.protocol!=="https:"||url.username||url.password||!url.hostname||username.length>300||!password||password.length>16384||/[\x00\r\n]/.test(raw)||/[\x00]/.test(username+password)||items.length>=LIMIT)throw Error();
 items.push({origin:url.origin,username,password});}catch{skipped++;}}
 return {items,skipped};
}
module.exports={parse,MAX,LIMIT};
