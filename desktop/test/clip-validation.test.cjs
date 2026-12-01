'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{validate}=require('../src/clip-validation.cjs');
const clip={streams:[{codec_type:'video',duration:'3.0',avg_frame_rate:'5/1',nb_frames:'15'}],format:{duration:'3.0'}};
test('15 frames at 5fps is a valid 3 second clip regardless of progress timestamp',()=>{assert.equal(validate(clip,3),true);assert.equal(validate(clip,4),false);assert.equal(validate(clip,3,true),false);assert.equal(validate({...clip,streams:[...clip.streams,{codec_type:'audio'}]},3,true),true);});
test('audio-only and cover art cannot pass video validation',()=>{assert.equal(validate({streams:[{codec_type:'audio'}],format:{duration:3}},3),false);assert.equal(validate({streams:[{codec_type:'video',disposition:{attached_pic:1}}],format:{duration:3}},3),false);});
