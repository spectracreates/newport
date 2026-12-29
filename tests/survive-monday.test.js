const test = require("node:test");
const assert = require("node:assert");
const M = require("../public/survive-monday/engine.js");
const modes = ["chat", "system"];
const mean = (mode, params, days = 300) => {
  let g = 0, n = 0;
  for (let s = 1; s <= days; s++) { const r = M.runDay(mode, s, params, M.makeShocks(s, 3)).score(); g += r.good; n += r.total; }
  return (100 * g) / n;
};

test("every order is counted exactly once", () => {
  for (let s = 1; s <= 200; s++) for (const m of modes) {
    const r = M.runDay(m, s, {}, M.makeShocks(s, 6)).score();
    assert.equal(r.good + r.late + r.wrong + r.open, r.total);
  }
});
test("the same seed gives the same day", () => {
  for (const m of modes) assert.deepEqual(M.runDay(m, 42, {}, M.makeShocks(42, 4)).score(), M.runDay(m, 42, {}, M.makeShocks(42, 4)).score());
});
test("both companies get the same orders and work times", () => {
  const a = new M.Company("chat", 9), b = new M.Company("system", 9);
  assert.deepEqual(a.orders.map((o) => [o.client, o.arrives, o.due, o.work]), b.orders.map((o) => [o.client, o.arrives, o.due, o.work]));
});
test("nobody works two orders and no order has two workers", () => {
  for (const m of modes) {
    const c = new M.Company(m, 3), q = M.makeShocks(3, 6);
    while (c.t < M.CLOSE) {
      while (q.length && q[0].t <= c.t) c.shock(q.shift().type);
      c.step();
      const busy = c.crew.filter((x) => x.order).map((x) => x.order.id);
      assert.equal(new Set(busy).size, busy.length);
      assert.equal(busy.length, c.orders.filter((o) => o.state === "working").length);
      assert.ok(!c.crew.some((x) => x.sick && x.order));
    }
  }
});
test("more buried messages hurt the chat company", () => {
  assert.ok(mean("chat", { buried: 40 }) < mean("chat", { buried: 0 }));
});
test("the result is not rigged: a slow system loses to a perfect chat", () => {
  const perfect = { buried: 0, notice: 0, logging: 15 };
  assert.ok(mean("system", perfect) < mean("chat", perfect));
});
