"use strict";
const languages=[["pl","Polski"],["en","Angielski"],["de","Niemiecki"],["fr","Francuski"],["es","Hiszpański"],["it","Włoski"],["uk","Ukraiński"],["ja","Japoński"]];
function url(source,language){if(!languages.some(([code])=>code===language)||typeof source!=="string")return null;try{const u=new URL(source);if(!["http:","https:"].includes(u.protocol)||!u.hostname||u.username||u.password)return null;u.hash="";const target=new URL("https://translate.google.com/translate");target.searchParams.set("sl","auto");target.searchParams.set("tl",language);target.searchParams.set("u",u.href);return target.href;}catch{return null;}}
module.exports={languages,url};
