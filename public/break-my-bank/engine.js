// Break My Bank: the same customers, network and attacks hit two payment servers.
// Discrete-event simulation. No DOM, no real clock, seeded randomness.
(function (root, f) { if (typeof module === "object" && module.exports) module.exports = f(); else root.BankSim = f(); })(typeof self !== "undefined" ? self : this, function () {
  const PEOPLE = ["Ada", "Bola", "Chidi", "Dayo"];
  const OPENING = 100000;
  const TOTAL = OPENING * PEOPLE.length;
  const MAX_TRIES = 16;

  function rng(seed) {
    let a = seed >>> 0;
    return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }

  class Bank {
    constructor(kind, seed) {
      this.kind = kind;
      this.rand = rng(seed);
      this.t = 0;
      this.events = [];
      this.order = 0;
      this.balances = PEOPLE.map(() => OPENING);
      this.payments = new Map(); // what customers asked for, by payment id
      this.packets = []; // for drawing only
      this.netDownUntil = 0;
      this.downUntil = 0;
      this.epoch = 0; // goes up on every crash; work from an older epoch is dead
      this.moving = new Map(); // careless: debited, not yet credited
      this.journal = []; // careful: the only thing that survives a crash
      this.results = new Map(); // careful: payment id -> outcome
      this.busyUntil = 0;
    }

    at(t, fn) {
      const e = { t, n: this.order++, fn };
      let i = this.events.length;
      while (i > 0 && this.events[i - 1].t > t) i--;
      this.events.splice(i, 0, e);
    }
    runTo(t) {
      while (this.events.length && this.events[0].t <= t) { const e = this.events.shift(); this.t = e.t; e.fn(); }
      this.t = t;
    }
    settle() { while (this.events.length) this.runTo(this.events[0].t); }

    do(action) {
      if (action.type === "pay") this.pay(action);
      else if (action.type === "double") { const p = [...this.payments.values()].pop(); if (p) { this.at(this.t + 30, () => this.send(p)); this.at(this.t + 60, () => this.send(p)); } }
      else if (action.type === "net") this.netDownUntil = this.t + 1500;
      else if (action.type === "plug") this.crash();
    }

    // Customer side, identical for both banks.
    pay({ id, from, to, amount }) {
      const p = { id, from, to, amount, answer: null, debits: 0 };
      this.payments.set(id, p);
      this.attempt(p, 1);
    }
    attempt(p, n) {
      if (p.answer) return;
      this.send(p);
      this.at(this.t + 700, () => {
        if (p.answer || n >= MAX_TRIES) return;
        const wait = Math.min(200 * 1.5 ** n, 2000) + this.rand() * 200;
        this.at(this.t + wait, () => this.attempt(p, n + 1));
      });
    }
    travel(p, back, arrive) {
      const lag = 40 + this.rand() * 140;
      const lost = this.t < this.netDownUntil || this.rand() < 0.03;
      this.packets.push({ who: p.from, back, lost, t0: this.t, t1: this.t + lag });
      if (this.packets.length > 120) this.packets.splice(0, 60);
      if (!lost) this.at(this.t + lag, arrive);
    }
    send(p) { this.travel(p, false, () => { if (this.t >= this.downUntil) this[this.kind](p); }); }
    reply(p, outcome) { this.travel(p, true, () => { if (!p.answer) p.answer = outcome; }); }

    // The careless server: read, think, write the debit, think, write the credit.
    careless(p) {
      const epoch = this.epoch, a = this.balances[p.from], b = this.balances[p.to];
      this.at(this.t + 25, () => {
        if (epoch !== this.epoch) return;
        if (a < p.amount) return this.reply(p, "declined");
        this.balances[p.from] = a - p.amount;
        p.debits++;
        const ticket = {};
        this.moving.set(ticket, p.amount);
        this.at(this.t + 25, () => {
          this.moving.delete(ticket);
          if (epoch !== this.epoch) return; // crashed in between: the money is gone
          this.balances[p.to] = b + p.amount;
          this.reply(p, "paid");
        });
      });
    }

    // The careful server: one at a time, one atomic journal entry, one outcome per payment id.
    careful(p) {
      const epoch = this.epoch;
      this.busyUntil = Math.max(this.t, this.busyUntil) + 12;
      this.at(this.busyUntil, () => {
        if (epoch !== this.epoch) return; // nothing was written, so a retry is safe
        if (!this.results.has(p.id)) {
          const outcome = this.balances[p.from] >= p.amount ? "paid" : "declined";
          this.journal.push({ id: p.id, from: p.from, to: p.to, amount: p.amount, outcome });
          this.apply(this.journal[this.journal.length - 1]);
          if (outcome === "paid") p.debits++;
        }
        this.reply(p, this.results.get(p.id));
      });
    }
    apply(entry) {
      this.results.set(entry.id, entry.outcome);
      if (entry.outcome !== "paid") return;
      this.balances[entry.from] -= entry.amount;
      this.balances[entry.to] += entry.amount;
    }

    crash() {
      this.epoch++;
      this.downUntil = this.t + 1500;
      if (this.kind !== "careful") return;
      // Memory is wiped. The server rebuilds itself from the journal alone.
      this.balances = PEOPLE.map(() => OPENING);
      this.results = new Map();
      this.busyUntil = this.downUntil;
      this.journal.forEach((e) => this.apply(e));
    }

    audit() {
      let sum = 0;
      for (const b of this.balances) sum += b;
      for (const m of this.moving.values()) sum += m;
      let repeats = 0, unanswered = 0;
      for (const p of this.payments.values()) { if (p.debits > 1) repeats++; if (!p.answer) unanswered++; }
      return { sum, gap: sum - TOTAL, repeats, unanswered, payments: this.payments.size };
    }
  }

  function randomPay(r, id) {
    const from = Math.floor(r() * 4);
    return { type: "pay", id, from, to: (from + 1 + Math.floor(r() * 3)) % 4, amount: (1 + Math.floor(r() * 30)) * 500 };
  }
  function rush(r, id) {
    const from = Math.floor(r() * 4);
    return Array.from({ length: 10 }, (_, i) => ({ type: "pay", id: id + i, from, to: (from + 1 + (i % 3)) % 4, amount: 12000 }));
  }
  // A random bad day: 25 payments plus 3 to 6 attacks.
  function disaster(seed) {
    const r = rng(seed * 31 + 7), list = [];
    let id = 1;
    for (; id <= 25; id++) list.push(Object.assign({ t: Math.floor(r() * 6000) }, randomPay(r, id)));
    const n = 3 + Math.floor(r() * 4);
    for (let i = 0; i < n; i++) {
      const type = ["double", "net", "plug", "rush"][Math.floor(r() * 4)], t = 300 + Math.floor(r() * 6000);
      if (type === "rush") { rush(r, id).forEach((p) => list.push(Object.assign({ t }, p))); id += 10; } else list.push({ t, type });
    }
    return list.sort((a, b) => a.t - b.t);
  }
  function runDisaster(kind, seed) {
    const bank = new Bank(kind, seed);
    for (const a of disaster(seed)) { bank.runTo(a.t); bank.do(a); }
    bank.settle();
    return bank;
  }
  return { PEOPLE, OPENING, TOTAL, Bank, rng, randomPay, rush, disaster, runDisaster };
});
