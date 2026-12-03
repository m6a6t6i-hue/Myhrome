"use strict";
const test = require("node:test"), assert = require("node:assert");
const { EventEmitter } = require("node:events");
const { frames, HELLO_MAX } = require("../src/sync.cjs");

function fake() { const s = new EventEmitter(); s.destroyed = false; s.destroy = () => { s.destroyed = true; }; return s; }
const frame = (body) => { const h = Buffer.alloc(4); h.writeUInt32BE(body.length); return Buffer.concat([h, body]); };

test("frames reassembles frames split across chunks", () => {
  const s = fake(), got = [];
  frames(s, (b) => got.push(b.toString()));
  const all = Buffer.concat([frame(Buffer.from("hello")), frame(Buffer.from("world!"))]);
  for (let i = 0; i < all.length; i += 3) s.emit("data", all.subarray(i, i + 3));
  assert.deepStrictEqual(got, ["hello", "world!"]);
});

test("a frame over the pre-handshake limit is refused before buffering", () => {
  const s = fake(), got = [];
  frames(s, (b) => got.push(b), () => HELLO_MAX);
  const h = Buffer.alloc(4); h.writeUInt32BE(48 * 1024 * 1024);
  s.emit("data", h);
  assert.ok(s.destroyed);
  assert.strictEqual(got.length, 0);
});

test("the limit can grow after the first frame", () => {
  const s = fake(), got = [];
  let keyed = false;
  frames(s, (b) => { got.push(b.length); keyed = true; }, () => (keyed ? 1 << 20 : HELLO_MAX));
  s.emit("data", Buffer.concat([frame(Buffer.alloc(100)), frame(Buffer.alloc(100000))]));
  assert.deepStrictEqual(got, [100, 100000]);
  assert.ok(!s.destroyed);
});
