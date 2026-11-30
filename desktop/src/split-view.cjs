"use strict";
const MIN_WIDTH=680,GAP=2;
function eligible(t){return !!t&&!t.priv&&!t.note&&!t.error&&!t.pendingRestore&&typeof t.url==="string"&&/^https?:\/\//i.test(t.url);}
function bounds(width,height,top=80){if(!Number.isFinite(width)||width<MIN_WIDTH||!Number.isFinite(height)||height<1)return null;const w=Math.floor(width),h=Math.floor(height),left=Math.floor((w-GAP)/2);return [{x:0,y:top,width:left,height:h},{x:left+GAP,y:top,width:w-left-GAP,height:h}];}
module.exports={eligible,bounds,MIN_WIDTH};
