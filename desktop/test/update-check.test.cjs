"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const {newer,releaseVersion,check}=require("../src/update-check.cjs");
const asset=name=>({name,state:"uploaded",size:42});
const release=v=>({draft:false,assets:[asset("Myhrome-"+v+"-arm64.apk"),asset("Myhrome-"+v+"-Setup.exe")]});
test("numeric versions",()=>{assert.equal(newer("0.3.10","0.3.9"),true);assert.equal(newer("0.3.3","0.3.3"),false);assert.equal(newer("0.3.2","0.3.3"),false);assert.throws(()=>newer("invalid","0.3.3"));});
test("Windows update independent of Android",()=>{assert.equal(releaseVersion(release("0.3.4")),"0.3.4");assert.equal(releaseVersion({assets:[asset("Myhrome-0.3.4-arm64.apk")]}),null);assert.equal(releaseVersion({draft:true,assets:release("0.3.4").assets}),null);assert.equal(releaseVersion({assets:[asset("Myhrome-0.3.4-arm64.apk"),asset("Myhrome-0.3.3-Setup.exe")]}),"0.3.3");assert.equal(releaseVersion({assets:[asset("Myhrome-0.3.9-Setup.exe"),asset("Myhrome-0.3.10-Setup.exe")]}),"0.3.10");});
test("check outcomes and offline",async()=>{const req=async()=>({ok:true,json:async()=>release("0.3.4")});assert.equal((await check("0.3.3",req)).status,"available");assert.equal((await check("0.3.4",req)).status,"current");assert.equal((await check("0.3.4",async()=>({ok:true,json:async()=>({assets:[]})}))).status,"building");await assert.rejects(check("0.3.4",async()=>({ok:false,status:403})));});
