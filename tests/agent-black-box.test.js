const test = require("node:test"), assert = require("node:assert");
const X = require("../public/agent-black-box/engine.js");
const none = {}, all = { phone: true, data: true, retry: true };
test("without guards every case goes wrong; with all guards every case is right", () => {
  for (const k in X.CASES) { const c = X.CASES[k]; assert.equal(X.verdict(c, X.run(c, none)).ok, false, k); assert.equal(X.verdict(c, X.run(c, all)).ok, true, k); }
});
test("one guard fixes each case", () => {
  for (const [k, g] of [["name", "phone"], ["trick", "data"], ["down", "retry"]]) assert.ok(X.verdict(X.CASES[k], X.run(X.CASES[k], { [g]: true })).ok, k);
});
test("replaying from any step gives the same recording", () => {
  for (const k in X.CASES) { const c = X.CASES[k], h = X.run(c, none); for (let i = 0; i <= h.length; i++) assert.deepEqual(X.run(c, none, h.slice(0, i)), h); }
});
test("changing a step leaves the past alone and changes the future", () => {
  const c = X.CASES.name, h = X.run(c, none), f = X.rewind(c, none, h, 2, { order: X.ORDERS[1], matches: 2 });
  assert.deepEqual(f.slice(0, 2), h.slice(0, 2)); assert.ok(f[2].edited); assert.ok(X.verdict(c, f).ok);
});
test("it points at the step that caused the problem", () => {
  const at = (k) => { const h = X.run(X.CASES[k], none); return h[X.firstFault(X.CASES[k], h)].kind; };
  assert.equal(at("name"), "lookup"); assert.equal(at("trick"), "plan"); assert.equal(at("down"), "decision");
});
