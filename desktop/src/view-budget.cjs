"use strict";
// Cache cost is conservative UTF-16 string size, not actual process RSS.
class IconCache{
 constructor(limit=4*1024*1024,maxEntries=300){this.limit=limit;this.maxEntries=maxEntries;this.entries=new Map();this.bytes=0;}
 get(key){const v=this.entries.get(key);if(v===undefined)return;this.entries.delete(key);this.entries.set(key,v);return v;}
 set(key,value){if(typeof value!=="string"||!value||value.length*2>this.limit)return;const old=this.entries.get(key);if(old!==undefined){this.bytes-=old.length*2;this.entries.delete(key);}this.entries.set(key,value);this.bytes+=value.length*2;while(this.bytes>this.limit||this.entries.size>this.maxEntries){const k=this.entries.keys().next().value;this.bytes-=this.entries.get(k).length*2;this.entries.delete(k);}}
}
function updateView(t,visible,bounds){const prior=t.lastViewBounds;if(!prior||["x","y","width","height"].some(k=>prior[k]!==bounds[k])){t.view.setBounds(bounds);t.lastViewBounds={...bounds};}if(t.lastViewVisible!==visible){t.view.setVisible(visible);t.lastViewVisible=visible;}}
module.exports={IconCache,updateView};
