const test = require("node:test"), assert = require("node:assert");
const B = require("../public/break-my-bank/engine.js");
test("careful bank: 2,000 random disasters, no money lost or made", () => {
  for (let s = 1; s <= 2000; s++) {
    const b = B.runDisaster("careful", s), a = b.audit();
    assert.equal(a.gap, 0, "seed " + s); assert.equal(a.repeats, 0, "seed " + s); assert.equal(a.unanswered, 0, "seed " + s);
    assert.ok(b.balances.every((x) => x >= 0));
    assert.equal(new Set(b.journal.map((e) => e.id)).size, b.journal.length);
    for (const p of b.payments.values()) assert.equal(b.results.get(p.id), p.answer);
    const before = b.balances.slice(); b.crash(); assert.deepEqual(b.balances, before);
  }
});
test("careless bank does break, so the attacks are real", () => {
  let gap = 0, rep = 0; for (let s = 1; s <= 300; s++) { const a = B.runDisaster("careless", s).audit(); if (a.gap) gap++; if (a.repeats) rep++; }
  assert.ok(gap > 100 && rep > 100, gap + " " + rep);
});
test("with a calm network and one payment at a time, both banks agree", () => {
  for (const k of ["careless", "careful"]) { const b = new B.Bank(k, 1); b.rand = () => 0.5; for (let i = 1; i <= 10; i++) { b.do({ type: "pay", id: i, from: 0, to: 1, amount: 1000 }); b.settle(); } assert.deepEqual(b.balances, [90000, 110000, 100000, 100000]); }
});
