// Vodafone AI running in the page alone, for hosts with no server such as GitHub Pages: the same scripted answers, cards and actions as server/,
// with no network. tests/test_engine.py checks both give identical results; change them together.
import * as D from "./engine-data.js";

const L = (en, ar) => ({ en, ar });
const find = (items, id) => items.find(x => x.id === id);
const clone = x => JSON.parse(JSON.stringify(x));
const r1 = n => Math.round(n * 10) / 10;
const sum = (a, f = x => x) => a.reduce((t, x) => t + f(x), 0);
const vat = a => Math.floor((a * D.VAT_PERCENT + 50) / 100);
const priced = sub => ({ subtotal: sub, vat: vat(sub), total: sub + vat(sub) });     // prices here are before VAT
const comma = n => n.toLocaleString("en-US");
const egp = (n, ar = false) => { const v = (n / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return ar ? `${v} ج.م` : `EGP ${v}`; };
const pad = n => String(n).padStart(2, "0");
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export class ActionError extends Error { constructor(en, ar) { super(en); this.text = L(en, ar); } }
const no = (en, ar) => { throw new ActionError(en, ar); };

class Account {
  constructor(today = new Date()) {
    this.today = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    this.name = L("Hashad", "حشاد"); this.number = "010 0555 0142";
    this.planId = "red_essential"; this.nextPlanId = null; this.renews = this.day(9);
    this.extra = { data: 0, minutes: 0 }; this.used = { data: 33.6, minutes: 910, sms: 38 };
    this.daily = [[.5, .4, .3], [.6, .4, .2], [.5, .5, .4], [.7, .4, .3], [2.1, .5, .4], [2.6, .6, .4], [1.5, .4, .3]];
    this.bill = { paid: false, due: this.day(6), previous_subtotal: 42000, lines: [
      { id: "plan", name: L("RED Essential plan", "باقة RED Essential"), amount: 42000 },
      { id: "roaming", name: L("Calls while roaming", "مكالمات التجوال"), amount: 9650, new: true, detail: L("2 calls from Türkiye, 11 minutes, no roaming bundle active", "مكالمتين من تركيا، 11 دقيقة، من غير باقة تجوال") },
      { id: "extra", name: L("5 GB extra", "5 جيجا إضافية"), amount: 4500, new: true, detail: L("Added when your data ran out", "اتضافت لما الإنترنت خلص") }] };
    this.roaming = null; this.alerts = new Set(); this.handover = false; this.autopay = null; this.points = 1240; this.stopped = new Set();
    this.sim = { status: "active", type: "eSIM", puk: "55501420" };
  }
  day(n) { const d = new Date(this.today); d.setDate(d.getDate() + n); return iso(d); }
  monthIndex(back) { return (this.today.getFullYear() * 12 + this.today.getMonth() - back); }
  usage() {
    const p = find(D.PLANS, this.planId), m = (total, used) => ({ total, used, left: r1(total - used) });
    const data = m(p.data_gb + this.extra.data, this.used.data), pace = r1(sum(this.daily, d => sum(d)) / this.daily.length);
    const lasts = Math.trunc(data.left / pace), renew = 9;
    return { plan: p.name, number: this.number, renews: this.renews, days_to_renewal: renew, data, minutes: m(p.minutes + this.extra.minutes, this.used.minutes), sms: m(p.sms, this.used.sms),
      pace_gb_per_day: pace, days_data_will_last: lasts, runs_out_early: lasts < renew, short_by_gb: Math.max(0, r1(pace * renew - data.left)) };
  }
  usageHistory() {
    const days = this.daily.map(([video, social, other], i) => ({ date: this.day(i - this.daily.length), video, social, other, total: r1(video + social + other) }));
    const total = r1(sum(days, d => d.total)), video = r1(sum(days, d => d.video));
    return { days, total, average: r1(total / days.length), video_total: video, video_percent: Math.round(100 * video / total), peak: days.reduce((a, d) => d.total > a.total ? d : a) };
  }
  billView() {
    const { previous_subtotal: prev, ...b } = clone(this.bill), now = priced(sum(b.lines, x => x.amount)), previous_total = priced(prev).total;
    return { ...b, ...now, previous_total, change: now.total - previous_total, autopay: this.autopay };
  }
  billHistory() {
    const past = [42000, 42000, 46500, 42000, this.bill.previous_subtotal].map(s => priced(s).total);
    const months = [...past, this.billView().total].map((total, i) => {
      const m = this.monthIndex(5 - i);
      return { month: `${Math.floor(m / 12)}-${pad(m % 12 + 1)}-01`, total, note: i === 2 ? L("5 GB extra", "5 جيجا إضافية") : i === 5 ? L("Calls while roaming, and 5 GB extra", "مكالمات تجوال و5 جيجا إضافية") : null };
    });
    return { months, usual: past[0], highest: months.reduce((a, x) => x.total > a.total ? x : a).month };
  }
  services() {
    const items = D.SERVICES.map(({ days, ...s }) => ({ ...s, stopped: this.stopped.has(s.id), since: days ? this.day(-days) : null }));
    return { items, price: sum(items.filter(s => !s.stopped), s => s.price) };
  }
  home() { const u = this.usage(), b = this.billView(); return { left: u.data.left, total: u.data.total, early: u.runs_out_early, lasts: u.days_data_will_last, renews: u.renews, bill: { total: b.total, due: b.due, paid: b.paid }, points: this.points }; }
  plansView() { const cur = find(D.PLANS, this.planId); return { current: this.planId, next: this.nextPlanId, renews: this.renews, plans: D.PLANS.map(p => ({ ...p, price_change: p.price - cur.price, data_change: p.data_gb - cur.data_gb })) }; }
}

function props(acc, card, focus) {
  const pick = (ids, fallback) => ids.includes(focus) ? focus : fallback;
  switch (card) {
    case "usage": return acc.usage();
    case "usage_history": return acc.usageHistory();
    case "bill": return acc.billView();
    case "plans": { const ids = D.PLANS.map(p => p.id).filter(id => id !== acc.planId); return { ...acc.plansView(), focus: pick(ids, ids[0]) }; }
    case "addons": {
      const u = acc.usage(), opts = D.ADDONS.filter(a => a.kind === "data"); let rec = null;
      if (u.short_by_gb) rec = (opts.find(a => a.amount >= u.short_by_gb) || opts[opts.length - 1]).id;
      return { items: D.ADDONS, focus: pick(D.ADDONS.map(a => a.id), rec), short_by_gb: u.short_by_gb, renews: u.renews, vat_percent: D.VAT_PERCENT };
    }
    case "roaming": return { countries: D.COUNTRIES, focus: pick(D.COUNTRIES.map(c => c.id), D.COUNTRIES[0].id), active: acc.roaming };
    case "network": return { areas: D.AREAS, focus: pick(D.AREAS.map(a => a.id), D.AREAS[0].id), alerts: [...acc.alerts].sort() };
    case "bill_history": return acc.billHistory();
    case "services": return acc.services();
    case "send_data": { const left = acc.usage().data.left; return { contacts: D.CONTACTS, sizes: D.SEND_SIZES.filter(n => n <= left), left_gb: left, focus: pick(D.CONTACTS.map(c => c.id), D.CONTACTS[0].id) }; }
    case "rewards": { const items = D.REWARDS.map(r => ({ ...r, missing: Math.max(0, r.points - acc.points) })), ids = items.filter(r => !r.missing).map(r => r.id); return { points: acc.points, items, focus: pick(ids, ids.length ? ids[ids.length - 1] : null) }; }
    case "sim": return { ...acc.sim, number: acc.number };
  }
}

// ---- actions: a proposal is only a question; confirm() is reached only from the customer's tap ----
const CONFIRM = L("Slide to confirm", "اسحب للتأكيد");
const BUILD = {
  pay_bill(a) {
    const b = a.billView(); if (b.paid) no("This bill is already paid.", "الفاتورة دي مدفوعة خلاص.");
    return { title: L("Pay your bill", "ادفع فاتورتك"), rows: [], headline: L(egp(b.total), egp(b.total, true)), subtotal: b.subtotal, vat: b.vat, total: b.total, methods: D.PAY_METHODS, cta: L("Slide to pay", "اسحب للدفع"), done: L("Bill paid", "الفاتورة اتدفعت") };
  },
  buy_addons(a, { item_ids = [] }) {
    const items = addons(item_ids);
    return { title: L("Confirm your add-on", "أكّد الإضافة"), rows: items.map(i => ({ name: i.name, amount: i.price })), ...priced(sum(items, i => i.price)), note: L("Added to your next bill", "هتتضاف على فاتورتك الجاية"), cta: CONFIRM, done: L("Added to your line", "اتضافت على خطك") };
  },
  change_plan(a, { plan_id }) {
    const p = find(D.PLANS, plan_id) || no("That plan isn't available.", "الباقة دي مش متاحة.");
    if (plan_id === a.planId) no("You're already on this plan.", "إنت على الباقة دي خلاص.");
    if (plan_id === a.nextPlanId) no("This change is already booked.", "التغيير ده متسجل خلاص.");
    return { title: L("Move to " + p.name, "انقل على " + p.name), rows: [{ name: L("Monthly price", "السعر الشهري"), amount: p.price }], ...priced(p.price), starts: a.renews, headline: L(p.name, p.name),
      note: L("You keep your current plan until then", "هتفضل على باقتك الحالية لحد المعاد ده"), cta: CONFIRM, done: L("Plan change booked", "تغيير الباقة اتسجل") };
  },
  buy_roaming(a, { country_id, bundle_id }) {
    const c = find(D.COUNTRIES, country_id), b = c && find(c.bundles, bundle_id);
    if (!b) no("That roaming bundle isn't available for this country.", "باقة التجوال دي مش متاحة للبلد دي.");
    if (a.roaming) no("You already have a roaming bundle ready to use.", "عندك باقة تجوال جاهزة خلاص.");
    const name = L(`${c.name.en}, ${b.days} days`, `${c.name.ar}، ${b.days} يوم`);
    return { title: L("Confirm your roaming bundle", "أكّد باقة التجوال"), rows: [{ name, amount: b.price }], headline: name, ...priced(b.price),
      note: L("Starts when you first connect abroad. Added to your next bill", "بتبدأ أول ما تتصل بالشبكة برّه. هتتضاف على فاتورتك الجاية"), cta: CONFIRM, done: L("Roaming is ready", "التجوال جاهز") };
  },
  outage_alert(a, { area_id }) {
    const r = find(D.AREAS, area_id); if (!r || r.status === "ok") no("There's no open network issue in that area.", "مفيش مشكلة مفتوحة في المنطقة دي.");
    if (a.alerts.has(r.id)) no("You're already set to get this update.", "إنت مسجّل للتحديث ده خلاص.");
    return { title: L("Text me when it's fixed", "ابعتولي رسالة لما تتصلّح"), headline: r.name, rows: [{ name: L("Area", "المنطقة"), text: r.name, preview: true }, { name: L("Send to", "على رقم"), number: a.number }], cta: L("Confirm", "تأكيد"), done: L("We'll text you", "هنبعتلك رسالة") };
  },
  handover(a) {
    if (a.handover) no("You're already in the queue.", "إنت في الانتظار خلاص.");
    return { title: L("Talk to a person", "كلّم موظف"), rows: [{ name: L("We'll share", "هنشارك معاه"), text: L("This chat and your number", "المحادثة دي ورقمك") }], cta: L("Connect me", "وصّلني"), done: L("You're in the queue", "إنت في الانتظار") };
  },
  autopay(a) {
    if (a.autopay) no("Autopay is already on.", "الدفع التلقائي شغال خلاص.");
    return { title: L("Set up Autopay", "شغّل الدفع التلقائي"), rows: [{ name: L("What we pay", "هندفع إيه"), text: L("Your full bill", "الفاتورة كاملة") }, { name: L("When", "إمتى"), text: L("On the due date, every month", "في آخر معاد، كل شهر") }], methods: D.PAY_METHODS,
      note: L("Starts with your next bill. You can turn it off any time", "بيبدأ من الفاتورة الجاية. تقدر توقفه في أي وقت"), slide: true, cta: L("Slide to turn on", "اسحب للتشغيل"), done: L("Autopay is on", "الدفع التلقائي اشتغل") };
  },
  autopay_off(a) {
    if (!a.autopay) no("Autopay isn't on.", "الدفع التلقائي مش شغال.");
    return { title: L("Turn off Autopay", "وقّف الدفع التلقائي"), rows: [], note: L("You'll need to pay each bill yourself", "هتحتاج تدفع كل فاتورة بنفسك"), cta: L("Turn off Autopay", "وقّف الدفع التلقائي"), done: L("Autopay is off", "الدفع التلقائي اتوقف") };
  },
  stop_service(a, { service_id }) {
    const s = find(a.services().items, service_id); if (!s || !s.price) no("That service can't be stopped here.", "الخدمة دي مينفعش تتوقف من هنا.");
    if (s.stopped) no("This service is already stopped.", "الخدمة دي متوقفة خلاص.");
    return { title: L("Stop " + s.name.en, "وقّف " + s.name.ar), headline: s.name, rows: [{ name: L("You'll save each month", "هتوفّر كل شهر"), amount: s.price }], note: L("It won't be on your next bill", "مش هتتحسب على فاتورتك الجاية"), cta: L("Stop service", "وقّف الخدمة"), done: L("Service stopped", "الخدمة اتوقفت") };
  },
  send_data(a, { contact_id, gb }) {
    const c = find(D.CONTACTS, contact_id); if (!c || !D.SEND_SIZES.includes(gb)) no("Choose a saved contact and an amount.", "اختار رقم متسجل والكمية.");
    const left = a.usage().data.left; if (gb > left) no("You don't have enough data left to send that.", "الإنترنت الفاضل مش كفاية.");
    const after = r1(left - gb);
    return { title: L(`Send ${gb} GB to ${c.name.en}`, `ابعت ${gb} جيجا لـ${c.name.ar}`), rows: [{ name: L("To", "إلى"), number: c.number }, { name: L("You'll have left", "هيفضلك"), text: L(`${after} GB`, `${after} جيجا`), preview: true }],
      note: L("Free to send. It can't be taken back", "الإرسال مجاني، ومينفعش يرجع"), slide: true, cta: L("Slide to send", "اسحب للإرسال"), done: L(`${gb} GB sent to ${c.name.en}`, `${gb} جيجا وصلوا لـ${c.name.ar}`) };
  },
  redeem_reward(a, { reward_id }) {
    const r = find(D.REWARDS, reward_id) || no("That reward isn't available.", "المكافأة دي مش متاحة.");
    if (r.points > a.points) no("You don't have enough points for this yet.", "نقطك لسه مش كفاية للمكافأة دي.");
    const n = x => L(comma(x), comma(x));
    return { title: L("Redeem " + r.name.en, "استبدل " + r.name.ar), rows: [{ name: L("Points used", "النقط المستخدمة"), text: n(r.points) }, { name: L("Points left", "النقط الفاضلة"), text: n(a.points - r.points) }],
      note: L("Valid until your plan renews", "صالحة لحد تجديد باقتك"), cta: L("Slide to redeem", "اسحب للاستبدال"), slide: true, done: L("Reward added", "المكافأة اتضافت") };
  },
  suspend_line(a) {
    if (a.sim.status === "blocked") no("Your line is already blocked.", "خطك موقوف خلاص.");
    return { title: L("Block your line", "وقّف خطك"), slide: true, rows: [{ name: L("Number", "الرقم"), number: a.number }, { name: L("Stops", "هيقف"), text: L("Calls, texts and data", "المكالمات والرسايل والإنترنت") }],
      note: L("You keep your number and can unblock it any time", "رقمك محفوظ وتقدر ترجّعه في أي وقت"), headline: L("No one can use your line", "محدش يقدر يستخدم خطك"), cta: L("Slide to block", "اسحب للإيقاف"), done: L("Your line is blocked", "خطك اتوقف") };
  },
  restore_line(a) {
    if (a.sim.status !== "blocked") no("Your line is already working.", "خطك شغال خلاص.");
    return { title: L("Unblock your line", "رجّع خطك"), rows: [{ name: L("Number", "الرقم"), number: a.number }], headline: L("Calls, texts and data work again", "المكالمات والرسايل والإنترنت رجعوا"), cta: L("Unblock my line", "رجّع خطي"), done: L("Your line is back on", "خطك رجع يشتغل") };
  },
};
function addons(ids) { ids = [...new Set(ids)]; const items = D.ADDONS.filter(a => ids.includes(a.id)); if (!items.length || items.length !== ids.length) no("That add-on isn't available.", "الإضافة دي مش متاحة."); return items; }
const build = (acc, kind, args) => (Object.hasOwn(BUILD, kind) ? BUILD[kind] : () => no("I can't do that here.", "مش هقدر أعمل ده هنا."))(acc, args || {});
const APPLY = {
  pay_bill: a => { a.bill.paid = true; }, autopay: (a, _, pay) => { a.autopay = pay.id; }, autopay_off: a => { a.autopay = null; },
  buy_addons: (a, x) => addons(x.item_ids).forEach(i => { a.extra[i.kind] += i.amount; }), change_plan: (a, x) => { a.nextPlanId = x.plan_id; },
  buy_roaming: (a, x) => { a.roaming = { country_id: x.country_id, bundle_id: x.bundle_id }; }, outage_alert: (a, x) => { a.alerts.add(x.area_id); }, handover: a => { a.handover = true; },
  stop_service: (a, x) => { a.stopped.add(x.service_id); }, send_data: (a, x) => { a.used.data = r1(a.used.data + x.gb); },
  redeem_reward: (a, x) => { const r = find(D.REWARDS, x.reward_id); a.points -= r.points; a.extra[r.kind] += r.amount; },
  suspend_line: a => { a.sim.status = "blocked"; }, restore_line: a => { a.sim.status = "active"; },
};

export class Engine {
  constructor(today, pace = 22) { this.account = new Account(today); this.actions = new Map(); this.pace = pace; this.count = 0; }
  newChat() { this.actions.forEach(a => { if (a.status === "pending") a.status = "cancelled"; }); return { home: this.account.home() }; }
  propose(kind, args) {
    const view = build(this.account, kind, args), id = `a${++this.count}`;
    this.actions.set(id, { kind, args: args || {}, total: view.total, at: Date.now(), status: "pending" });
    return { ...view, action_id: id, kind, charge: "total" in view || !!view.slide };
  }
  cancel(id) { const a = this.actions.get(id); if (a?.status === "pending") a.status = "cancelled"; return { ok: true }; }
  confirm(id, method) {
    const a = this.actions.get(id), acc = this.account;
    if (a?.status !== "pending") no("This request is no longer open.", "الطلب ده مبقاش مفتوح.");
    if (Date.now() - a.at > 15 * 60e3) { a.status = "expired"; no("This request timed out. Please ask again.", "الطلب ده وقته انتهى. اطلبه تاني."); }
    const view = build(acc, a.kind, a.args);      // check again: the account may have changed
    if (view.total !== a.total) { a.status = "expired"; no("The price changed. Please ask again.", "السعر اتغيّر. اطلبه تاني."); }
    const pay = view.methods && (find(D.PAY_METHODS, method) || no("Choose how you'd like to pay.", "اختار طريقة الدفع.")), before = acc.usage();
    APPLY[a.kind](acc, a.args, pay);
    a.status = "done";
    const now = new Date(), out = { kind: a.kind, title: view.done, rows: view.rows.filter(r => !r.preview), ref: "VF-" + Math.floor(Math.random() * 0x1000000).toString(16).toUpperCase().padStart(6, "0"), at: `${iso(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}` };
    for (const k of ["subtotal", "vat", "total", "starts", "note", "headline"]) if (k in view) out[k] = view[k];
    if (pay) out.method = pay;
    const after = acc.usage(), m = ["data", "minutes"].find(x => after[x].left !== before[x].left);
    if (m) out.meter = { kind: m, before: before[m].left, left: after[m].left, total: after[m].total };
    if (a.kind === "handover") out.wait_minutes = 4;
    return out;
  }
  // Same signature as the server's POST routes.
  async call(path, body) {
    switch (path) {
      case "/api/session": return { agent: "scripted", name: this.account.name, home: this.account.home() };
      case "/api/new-chat": return this.newChat();
      case "/api/propose": return this.propose(body.kind, body.args);
      case "/api/confirm": return this.confirm(body.action_id, body.method);
      case "/api/cancel": return this.cancel(body.action_id);
    }
  }

  async *chat(text) {
    const ar = /[\u0600-\u06FF]/.test(text), wait = ms => this.pace ? new Promise(r => setTimeout(r, ms)) : null;
    const intent = (D.INTENTS.find(([, rx]) => new RegExp(rx, "i").test(text)) || ["other"])[0];
    const steps = [];
    try { this.answer(intent, text, ar, steps); }
    catch (e) { if (!(e instanceof ActionError)) throw e; steps.push(e.text[ar ? "ar" : "en"]); }
    for (const s of steps) {
      if (typeof s === "string") for (const part of s.match(/\S+\s*/g)) { await wait(this.pace); yield { type: "text", delta: part }; }
      else { yield s; if (s.type === "status" && s.pause) await wait(this.pace * 30); }
    }
    if (!["handover", "pay", "roaming", "addons", "send", "lost", "restore", "autopay", "autopay_off"].includes(intent)) yield { type: "suggest", items: (D.SUGGEST[intent] || D.SUGGEST.other)[ar ? 1 : 0] };
    yield { type: "done" };
  }

  // Pushes the status, sentences and card for one reply, in the order they appear.
  answer(intent, text, ar, out) {
    const acc = this.account, t = (en, arabic) => out.push(ar ? arabic : en);
    const work = (key, pause = true) => out.push({ type: "status", key, pause });
    const show = (card, focus) => out.push({ type: "card", card, props: props(acc, card, focus) });
    const ask = (kind, args) => ({ type: "card", card: "confirm", props: this.propose(kind, args || {}) });
    const pick = words => (Object.entries(words).find(([, rx]) => new RegExp(rx, "i").test(text)) || [])[0];
    const u = acc.usage(), left = u.data.left;
    switch (intent) {
      case "usage": work("usage");
        if (u.runs_out_early) t(`You have **${left} GB** left. At your current pace that lasts about ${u.days_data_will_last} days, and your plan renews in ${u.days_to_renewal}.`, `فاضلك **${left} جيجا**. على استهلاكك الحالي هيكفوا حوالي ${u.days_data_will_last} أيام، وباقتك بتتجدد بعد ${u.days_to_renewal} أيام.`);
        else t(`You have **${left} GB** left, enough to reach your renewal in ${u.days_to_renewal} days at your current pace.`, `فاضلك **${left} جيجا**، وهيكفوك لحد التجديد بعد ${u.days_to_renewal} أيام على استهلاكك الحالي.`);
        return show("usage");
      case "why_usage": { work("usage"); const h = acc.usageHistory();
        t(`Mostly video. It took **${h.video_percent}%** of the ${h.total} GB you used in the last 7 days, and one day alone reached ${h.peak.total} GB. Lowering video quality on mobile data would help most.`,
          `أغلبه فيديو. الفيديو أخد **${h.video_percent}%** من الـ${h.total} جيجا اللي استهلكتهم في آخر 7 أيام، وفي يوم واحد وصلت لـ${h.peak.total} جيجا. لو قللت جودة الفيديو على باقة الموبايل هتفرق جداً.`);
        return show("usage_history"); }
      case "bill": { work("bill"); const b = acc.billView();
        if (b.paid) t("This bill is paid, so there's nothing due right now.", "الفاتورة دي مدفوعة، ومفيش حاجة مستحقة دلوقتي.");
        else t(`Your bill is **${egp(b.total)}**. That's ${egp(b.change)} more than last month, because of calls you made while roaming and a data add-on.`, `فاتورتك **${egp(b.total, true)}**. دي أعلى من الشهر اللي فات بـ${egp(b.change, true)}، بسبب مكالمات عملتها وإنت في التجوال وإضافة إنترنت.`);
        return show("bill"); }
      case "pay": { work("bill"); const c = ask("pay_bill"); t("Here's what you'd pay. Choose how, then slide to confirm.", "ده المبلغ المطلوب. اختار طريقة الدفع واسحب للتأكيد."); return out.push(c); }
      case "addons": work("addons");
        if (u.short_by_gb) t(`At your current pace you'd be about **${u.short_by_gb} GB** short before renewal, so I've picked the add-on that covers it. You can change it.`, `على استهلاكك الحالي هينقصك حوالي **${u.short_by_gb} جيجا** قبل التجديد، فاخترتلك الإضافة اللي تكفي. تقدر تغيرها.`);
        else t("Your data should last until renewal, so you may not need an add-on. Here are the options if you want one.", "الإنترنت بتاعك المفروض يكفي لحد التجديد، فممكن متحتاجش إضافة. دي الاختيارات لو حابب.");
        return show("addons");
      case "plans": { work("plans"); const p = find(acc.plansView().plans, "red_plus").price_change;
        t(`You're on **RED Essential**. RED Plus would cover your recent usage and costs ${egp(p)} more a month before VAT.`, `إنت على **RED Essential**. باقة RED Plus تكفي استهلاكك الأخير، وبتزيد ${egp(p, true)} في الشهر قبل الضريبة.`);
        return show("plans", /advance/i.test(text) ? "red_advance" : null); }
      case "roaming": { work("roaming"); const c = find(acc.bill.lines, "roaming").amount;
        t(`A bundle covers your data and calls while you're away. Without one last month, 11 minutes in Türkiye cost you ${egp(c)}.`, `الباقة بتغطي الإنترنت والمكالمات وإنت مسافر. من غير باقة الشهر اللي فات، 11 دقيقة في تركيا كلفوك ${egp(c, true)}.`);
        return show("roaming", pick(D.COUNTRY_WORDS)); }
      case "network": { work("network"); const id = pick(D.AREA_WORDS) || "nasr_city", a = find(D.AREAS, id);
        if (a.status === "ok") t(`Everything is working in ${a.name.en}. If it's still slow for you, a person can check your line.`, `كل حاجة شغالة في ${a.name.ar}. لو لسه بطيء عندك، موظف يقدر يفحص خطك.`);
        else t(`Yes, there's an issue in ${a.name.en}. Mobile data is slow, and we expect it fixed in about **${a.fix_hours} hours**. Calls are fine.`, `أيوه، فيه مشكلة في ${a.name.ar}. الإنترنت بطيء، ومتوقع يتصلّح خلال **${a.fix_hours} ساعات** تقريباً. المكالمات شغالة.`);
        return show("network", id); }
      case "history": { work("bill"); const h = acc.billHistory();
        t(`Your bill is usually **${egp(h.usual)}**. This month is the highest of the last six, because of roaming calls and extra data.`, `فاتورتك في العادي **${egp(h.usual, true)}**. الشهر ده أعلى فاتورة في آخر 6 شهور، بسبب مكالمات التجوال والإنترنت الإضافي.`);
        return show("bill_history"); }
      case "services": { work("services"); const v = acc.services(), n = v.items.filter(s => s.price && !s.stopped).length;
        if (n) t(`You have **${n} paid ${n === 1 ? "service" : "services"}**, adding ${egp(v.price)} a month before VAT. Stop any you don't use.`, `عليك **${n === 1 ? "خدمة واحدة مدفوعة" : "خدمتين مدفوعين"}**، بتزوّد ${egp(v.price, true)} في الشهر قبل الضريبة. وقّف اللي مش بتستخدمه.`);
        else t("You have no paid services, so nothing extra will be charged.", "مفيش عليك خدمات مدفوعة، ومفيش حاجة زيادة هتتحسب.");
        return show("services"); }
      case "rewards": { work("rewards"); const n = comma(acc.points), low = u.runs_out_early && ["r_2gb", "r_5gb", "r_10gb"].includes(props(acc, "rewards").focus);
        if (low) t(`You have **${n} points**. Your data is what's running low, so I've picked the biggest data reward you can get.`, `عندك **${n} نقطة**. الإنترنت عندك قرّب يخلص، فاخترتلك أكبر مكافأة إنترنت تقدر تاخدها.`);
        else t(`You have **${n} points**. Here's what you can get.`, `عندك **${n} نقطة**. دي الحاجات اللي تقدر تاخدها.`);
        return show("rewards"); }
      case "send": work("usage");
        t(`You have **${left} GB** left to share.${u.runs_out_early ? " It may not last until renewal, so a small amount is safer." : ""}`, `عندك **${left} جيجا** تقدر تبعت منهم.${u.runs_out_early ? " ممكن ميكفوش لحد التجديد، فالأحسن تبعت كمية صغيرة." : ""}`);
        return show("send_data", pick(D.CONTACT_WORDS));
      case "sim": work("sim"); t("Here's your SIM. If your phone asks for a PUK code, tap to show it below. Don't share it with anyone.", "دي بيانات شريحتك. لو الموبايل طلب كود PUK، دوس عشان تشوفه تحت. متديهوش لحد."); return show("sim");
      case "lost": {
        if (acc.sim.status === "blocked") { work("sim"); t("Your line is already blocked, so no one can use it. You can unblock it here when you're ready.", "خطك موقوف خلاص، ومحدش يقدر يستخدمه. تقدر ترجّعه من هنا وقت ما تحب."); return show("sim"); }
        work("sim", false); const c = ask("suspend_line");
        t("Sorry to hear that. Block your line now so no one can use it. You keep your number, and a person can help you move it to a new phone.", "ألف سلامة. وقّف خطك دلوقتي عشان محدش يستخدمه. رقمك محفوظ، وموظف يقدر يساعدك تنقله على موبايل جديد."); return out.push(c); }
      case "restore": { work("sim", false); const c = ask("restore_line"); t("Good news. Confirm and your line will work again.", "خبر حلو. أكّد وخطك هيرجع يشتغل."); return out.push(c); }
      case "autopay": { work("bill", false); const c = ask("autopay"); t("Autopay pays each bill on its due date, so you won't miss one. Choose how to pay.", "الدفع التلقائي بيدفع كل فاتورة في معادها، فمش هتفوتك واحدة. اختار طريقة الدفع."); return out.push(c); }
      case "autopay_off": { work("bill", false); const c = ask("autopay_off"); t("You can turn it off here.", "تقدر توقفه من هنا."); return out.push(c); }
      case "handover": { work("handover", false); const c = ask("handover"); t("I can connect you to someone. They'll see this chat, so you won't have to repeat yourself.", "أقدر أوصّلك بموظف. هيشوف المحادثة دي، فمش هتحتاج تعيد الكلام."); return out.push(c); }
      case "number": return t(`Your number is ${acc.number}.`, `رقمك هو \u2066${acc.number}\u2069.`);
      case "thanks": return t("You're welcome. Anything else on your line?", "العفو. محتاج حاجة تانية على خطك؟");
      case "hello": return t(`Hi ${acc.name.en}. Ask me about your data, bill, plan, points, roaming or network.`, `أهلاً يا ${acc.name.ar}. اسألني عن الإنترنت أو الفاتورة أو الباقة أو النقط أو التجوال أو الشبكة.`);
      default: return t("I'm running on scripted answers right now, so I can only help with data, bills, plans, points, services, your SIM, roaming and network. I can also connect you to a person.",
        "أنا شغال دلوقتي بردود جاهزة، فأقدر أساعدك في الإنترنت والفاتورة والباقات والنقط والخدمات والشريحة والتجوال والشبكة بس. وأقدر كمان أوصّلك بموظف.");
    }
  }
}
