"use strict";
class DownloadRate {
  constructor(){this.reset();}
  reset(){this.at=null;this.bytes=0;this.rate=0;this.last=null;}
  sample(bytes,now){
    if(!Number.isFinite(bytes)||bytes<0)return 0;
    if(this.at===null||bytes<this.bytes){this.reset();this.at=now;this.bytes=bytes;return 0;}
    const elapsed=now-this.at;
    if(elapsed>=500){
      const delta=bytes-this.bytes;
      const measured=delta*1000/elapsed;
      this.rate=delta>0?(this.rate>0?.6*measured+.4*this.rate:measured):0;
      this.at=now;this.bytes=bytes;
      if(delta>0)this.last=now;
    }
    return this.last===null||now-this.last>2500?0:this.rate;
  }
}
module.exports={DownloadRate};
