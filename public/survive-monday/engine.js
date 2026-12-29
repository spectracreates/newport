// Survive Monday: one small catering company, one working day, run two ways.
// Pure and seeded: no DOM, no clock. The same seed always gives the same day.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Monday = factory();
})(typeof self !== "undefined" ? self : this, function () {
  const OPEN = 480; // 8:00, in minutes after midnight
  const CLOSE = 1200; // 20:00, anything not delivered by now has failed
  const STAGES = ["Confirm", "Buy", "Cook", "Check", "Deliver"];
  const COOK = 2, DELIVER = 4;
  const CREW = [1, 1, 2, 1, 2]; // people per stage, the same in both companies
  const WORK = [8, 20, 45, 6, 40]; // average minutes per stage
  const DEFAULTS = { buried: 15, notice: 20, logging: 3 };
  const CLIENTS = ["Adaeze", "Tunde", "Halima", "Kunle", "Ngozi", "Femi", "Zainab", "Chidi", "Bisi", "Emeka", "Yetunde", "Sola", "Ibrahim", "Uche", "Funmi", "Dami", "Aisha", "Tobi", "Ife", "Musa"];

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // All luck is drawn here, once per order, so both companies get the same luck.
  function makeOrder(seed, id, arrives, due) {
    const r = rng(seed * 7919 + id * 104729 + 1);
    return {
      id, client: CLIENTS[(seed + id * 7) % CLIENTS.length], arrives, due,
      work: WORK.map((m) => Math.max(3, Math.round(m * (0.75 + r() * 0.5)))),
      buriedRoll: STAGES.map(() => r()),
      noticeRoll: STAGES.map(() => r()),
      changeRoll: r(), catchRoll: r(),
    };
  }

  function makeDay(seed) {
    const r = rng(seed);
    const orders = [];
    for (let id = 1; id <= 12; id++) {
      const arrives = OPEN + Math.floor(r() * 250);
      orders.push(makeOrder(seed, id, arrives, arrives + 230 + Math.floor(r() * 110)));
    }
    orders.sort((a, b) => a.arrives - b.arrives).forEach((o, i) => (o.id = i + 1));
    return orders;
  }

  const SHOCKS = ["sick", "supplier", "light", "traffic", "change", "rush"];

  function makeShocks(seed, count) {
    const r = rng(seed + 555);
    const bag = SHOCKS.slice();
    const out = [];
    for (let i = 0; i < count && bag.length; i++) {
      out.push({ type: bag.splice(Math.floor(r() * bag.length), 1)[0], t: OPEN + 60 + Math.floor(r() * 300) });
    }
    return out.sort((a, b) => a.t - b.t);
  }

  class Company {
    // mode "chat": handoffs are messages people must notice.
    // mode "system": handoffs land in a shared queue, soonest deadline first.
    constructor(mode, seed, params) {
      this.mode = mode;
      this.seed = seed;
      this.p = Object.assign({}, DEFAULTS, params);
      this.t = OPEN;
      this.orders = makeDay(seed).map((o) => this.enter(o));
      this.crew = [];
      CREW.forEach((n, stage) => { for (let i = 0; i < n; i++) this.crew.push({ stage, order: null, until: 0, sick: false }); });
      this.blocked = STAGES.map(() => 0); // stage cannot work before this time
      this.trafficUntil = 0;
      this.unseen = 0; // minutes work sat ready while nobody knew
      this.log = [];
    }

    enter(o) {
      const order = Object.assign({}, o, { stage: 0, state: "coming", seenAt: 0, late: false, needsChange: false, wrong: false, doneAt: null, extra: 0 });
      return order;
    }

    say(text) { this.log.push({ t: this.t, text }); }

    // An order becomes ready for its current stage. When does someone know?
    handOff(o, penalty) {
      o.state = "waiting";
      o.buried = false;
      if (this.mode === "system") { o.seenAt = this.t; return; }
      const wait = Math.min(-Math.log(1 - o.noticeRoll[o.stage]) * this.p.notice, this.p.notice * 3);
      o.seenAt = this.t + Math.round(wait) + (penalty || 0);
      if (o.buriedRoll[o.stage] * 100 < this.p.buried) {
        // Buried in the chat: found when the client calls an hour before the deadline.
        o.buried = true;
        o.seenAt = Math.max(o.seenAt + 15, o.due - 60);
      }
    }

    shock(type) {
      const t = this.t;
      if (type === "light") {
        this.blocked[COOK] = Math.max(this.blocked[COOK], t) + 60;
        for (const c of this.crew) if (c.stage === COOK && c.order) c.until += 60;
        this.say("Power cut. The kitchen stops for an hour.");
      } else if (type === "supplier") {
        this.blocked[1] = Math.max(this.blocked[1], t) + 60;
        for (const c of this.crew) if (c.stage === 1 && c.order) c.until += 60;
        this.say("The supplier is an hour late.");
      } else if (type === "traffic") {
        this.trafficUntil = Math.max(this.trafficUntil, t) + 120;
        for (const c of this.crew) if (c.stage === DELIVER && c.order) c.until += 20;
        this.say("Bridge blocked. Deliveries are 30 minutes slower for two hours.");
      } else if (type === "sick") {
        const well = this.crew.filter((c) => c.stage === COOK && !c.sick);
        if (well.length < 2) { this.say("The last cook is feeling fine, thank God."); return; }
        const cook = well.find((c) => c.order) || well[0];
        cook.sick = true;
        if (cook.order) {
          const o = cook.order;
          cook.order = null;
          this.handOff(o, 45); // in the chat, someone first has to ask where the food is
          this.say("A cook goes home sick. Order " + o.id + " needs a new owner.");
        } else this.say("A cook goes home sick.");
      } else if (type === "change") {
        const o = this.orders.find((x) => x.state !== "coming" && x.stage <= COOK && !x.needsChange && x.doneAt === null);
        if (!o) { this.say("A client wants a change, but every order is already cooked."); return; }
        o.needsChange = true;
        if (this.mode === "chat" && o.changeRoll * 100 < this.p.buried * 2) {
          o.wrong = true; // the cook never saw it
          this.say(o.client + " changes order " + o.id + ". The cook misses the message.");
        } else {
          o.extra += 15;
          const c = this.crew.find((x) => x.order === o && x.stage === COOK);
          if (c) { c.until += 15; o.extra -= 15; }
          this.say(o.client + " changes order " + o.id + ". The cook sees it.");
        }
      } else if (type === "rush") {
        const id = this.orders.length + 1;
        const o = this.enter(makeOrder(this.seed, id, t, t + 170));
        this.orders.push(o);
        this.say("Rush order from " + o.client + ", due in under 3 hours.");
      }
    }

    step() {
      this.t++;
      const t = this.t;
      for (const o of this.orders) {
        if (o.state === "coming" && o.arrives <= t) this.handOff(o);
        if (o.state === "waiting" && o.seenAt > t) this.unseen++;
      }
      for (const c of this.crew) {
        if (c.order && c.until <= t) { const o = c.order; c.order = null; this.finish(o); }
      }
      for (const c of this.crew) {
        if (c.order || c.sick || this.blocked[c.stage] > t) continue;
        const ready = this.orders.filter((o) => o.state === "waiting" && o.stage === c.stage && o.seenAt <= t);
        if (!ready.length) continue;
        ready.sort(this.mode === "system" ? (a, b) => a.due - b.due || a.id - b.id : (a, b) => a.seenAt - b.seenAt || a.id - b.id);
        const o = ready[0];
        let mins = o.work[c.stage];
        if (this.mode === "system") mins += this.p.logging; // the system is not free
        if (c.stage === COOK) { mins += o.extra; o.extra = 0; }
        if (c.stage === DELIVER && t < this.trafficUntil) mins += 30;
        o.state = "working";
        c.order = o;
        c.until = t + mins;
      }
      for (const o of this.orders) if (o.doneAt === null && o.state !== "coming" && t > o.due && !o.late) {
        o.late = true;
        this.say("Order " + o.id + " is now late.");
      }
    }

    finish(o) {
      if (o.stage === 3 && o.wrong && o.catchRoll < 0.6) {
        o.wrong = false;
        o.stage = COOK;
        this.say("The check catches order " + o.id + ". Back to the kitchen.");
        this.handOff(o);
        return;
      }
      if (o.stage === DELIVER) {
        o.state = "done";
        o.doneAt = this.t;
        if (o.wrong) this.say("Order " + o.id + " arrives, but it is wrong.");
        return;
      }
      o.stage++;
      this.handOff(o);
    }

    score() {
      let good = 0, late = 0, wrong = 0, open = 0;
      for (const o of this.orders) {
        if (o.doneAt === null) open++;
        else if (o.wrong) wrong++;
        else if (o.doneAt > o.due) late++;
        else good++;
      }
      return { total: this.orders.length, good, late, wrong, open, unseen: this.unseen };
    }
  }

  function runDay(mode, seed, params, shocks) {
    const c = new Company(mode, seed, params);
    const queue = shocks.slice();
    while (c.t < CLOSE) {
      while (queue.length && queue[0].t <= c.t) c.shock(queue.shift().type);
      c.step();
    }
    return c;
  }

  return { OPEN, CLOSE, STAGES, DEFAULTS, SHOCKS, Company, makeDay, makeShocks, runDay };
});
