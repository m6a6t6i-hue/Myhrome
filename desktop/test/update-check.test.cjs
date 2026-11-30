"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {newer,releaseVersion,releaseAsset,check}=require("../src/update-check.cjs");
const digest="sha256:"+"a".repeat(64);
const asset=name=>({name,state:"uploaded",size:42,digest});
const pair=name=>[asset(name),asset(name+".sha256")];
const data=assets=>({tag_name:"build-latest",draft:false,assets});
const release=v=>data([...pair("Myhrome-"+v+"-arm64.apk"),...pair("Myhrome-"+v+"-Setup.exe")]);
test("numeric versions",()=>{assert.equal(newer("0.3.10","0.3.9"),true);assert.equal(newer("0.3.3","0.3.3"),false);assert.equal(newer("0.3.2","0.3.3"),false);assert.throws(()=>newer("invalid","0.3.3"));});
test("Windows update independent of Android; incomplete newer release ignored",()=>{
 assert.equal(releaseVersion(release("0.3.4")),"0.3.4");
 assert.equal(releaseVersion(data(pair("Myhrome-0.3.4-arm64.apk"))),null);
 assert.equal(releaseVersion({...release("0.3.4"),draft:true}),null);
 assert.equal(releaseVersion({...release("0.3.4"),tag_name:"other"}),null);
 assert.equal(releaseVersion(data([...pair("Myhrome-0.3.9-Setup.exe"),asset("Myhrome-0.3.10-Setup.exe")])),"0.3.9");
 assert.equal(releaseVersion(data([...pair("Myhrome-0.3.9-Setup.exe"),...pair("Myhrome-0.3.10-Setup.exe")])),"0.3.10");
});
test("reject missing digests, empty, pending and duplicate assets; never trust remote URL",()=>{
 const n="Myhrome-0.9.0-Setup.exe",good=pair(n);
 for(const bad of [{...good[0],digest:""},{...good[0],size:0},{...good[0],state:"new"},{...good[0],size:"42"}])assert.equal(releaseAsset(data([bad,good[1]])),null);
 assert.equal(releaseAsset(data([...good,good[0]])),null);
 assert.equal(releaseAsset(data([good[0],{...good[1],digest:null}])),null);
 const a=releaseAsset(data([{...good[0],browser_download_url:"https://evil.invalid/a.exe"},good[1]]));
 assert.equal(a.url,"https://github.com/m6a6t6i-hue/Myhrome/releases/download/build-latest/"+n);assert.equal(a.digest,digest);
});
test("check outcomes and offline",async()=>{const req=async()=>new Response(JSON.stringify(release("0.3.4")));assert.equal((await check("0.3.3",req)).status,"available");assert.equal((await check("0.3.4",req)).status,"current");assert.equal((await check("0.3.4",async()=>new Response(JSON.stringify(data([]))))).status,"building");await assert.rejects(check("0.3.4",async()=>({ok:false,status:403})));});
test("oversized update metadata is rejected, including chunked responses",async()=>{await assert.rejects(check("0.6.21",async()=>new Response("{}",{headers:{"content-length":"1048577"}})),/too large/);let cancelled=false;const body=new ReadableStream({pull(c){c.enqueue(new Uint8Array(600000));},cancel(){cancelled=true;}});await assert.rejects(check("0.6.21",async()=>new Response(body)),/too large/);assert.equal(cancelled,true);});
