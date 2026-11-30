"use strict";
// A deferred entry is only a restored URL, never a previously loaded document.
function defer(tab,url){if(tab.priv||tab.sync||tab.url||tab.pendingRestore)throw Error("Not a fresh tab");tab.url=url;tab.pendingRestore=url;}
function take(tab,ready){if(!ready||!tab.pendingRestore)return null;const url=tab.pendingRestore;tab.pendingRestore=null;return url;}
function cancel(tab){tab.pendingRestore=null;}
module.exports={defer,take,cancel};
