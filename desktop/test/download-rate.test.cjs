"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {DownloadRate}=require("../src/download-rate.cjs");
test("download rate uses transferred bytes and monotonic elapsed time, resets on pause and stalled transfer",()=>{
 const r=new DownloadRate();
 assert.equal(r.sample(0,0),0);
 assert.equal(r.sample(2000000,1000),2000000);
 assert.equal(r.sample(2000000,2000),0);
 r.reset();assert.equal(r.sample(2000000,3000),0);
 assert.equal(r.sample(3000000,4000),1000000);
 assert.equal(r.sample(0,5000),0);
});
