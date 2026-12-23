import { h, icon, art, ltr, amt, radios, api, native, asset, plus } from "./dom.js";
import { t, money, num, date, month, weekday, time } from "./i18n.js";

const card = (title, ...kids) => h("section.card", { "aria-label": title }, ...kids);
const alertBox = (kind, ic, ...text) => h(`div.alert${kind ? "." + kind : ""}`, {}, icon(ic), h("p", {}, ...text));
const row = (a, b, cls = "") => h("div", { class: `row ${cls}`.trim() }, h("span", {}, a), h("span", {}, b));
const btn = (label, kind, onclick, cls = "") => h("button", { class: `btn ${kind} ${cls}`.trim(), onclick }, label);

// One choice from a set. `draw` returns the buttons' contents, `pick` runs on change.
function choice(cls, label, items, value, content, pick, itemCls) {
  const g = h(`div.${cls}`, { role: "radiogroup", "aria-label": label }, items.map(it => {
    const b = h(`button${itemCls ? "." + itemCls : ""}`, { role: "radio", "aria-checked": String(it.id === value), disabled: !!it.missing, onclick() {
      g.querySelectorAll("[role=radio]").forEach(x => x.setAttribute("aria-checked", String(x === b)));
      g.sync(); pick(it);
    } }, content(it));
    return b;
  }));
  return radios(g);
}
async function guarded(b, slot, lang, run) {
  b.disabled = true; slot.replaceChildren();
  try { await run(); }
  catch (e) { slot.replaceChildren(alertBox("err", "info", e.text?.[lang] || t(lang).err.server)); }
  finally { b.disabled = false; }
}

function usage(p, { lang, ask }) {
  const s = t(lang), box = h("div.gauge"), note = h("div");
  const LEN = Math.PI * 100;
  const fill = document.createElementNS("http://www.w3.org/2000/svg", "path");
  const track = fill.cloneNode(), svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 220 118"); svg.setAttribute("aria-hidden", "true");
  for (const [el, c] of [[track, "t"], [fill, "f"]]) { el.setAttribute("d", "M10 110a100 100 0 0 1 200 0"); el.setAttribute("class", c); svg.append(el); }
  const mid = h("div.mid"); box.append(svg, mid);
  const unit = { data: s.gb, minutes: s.min, sms: s.sms };
  const draw = k => {
    const m = p[k];
    fill.setAttribute("stroke-dasharray", `${Math.max(0, m.left / m.total) * LEN} ${LEN * 2}`);
    box.classList.toggle("warn", k === "data" && p.runs_out_early);
    mid.replaceChildren(h("b", {}, ltr(num(m.left))), h("span.cap", {}, s.leftOf(num(m.total), unit[k])));
    note.hidden = k !== "data";
  };
  note.append(p.runs_out_early ? alertBox("warn", "info", s.lasts(p.days_data_will_last)) : alertBox("ok", "tick-circle", s.enough));
  draw("data");
  const out = card(p.plan,
    h("div.head", {}, h("div.stack", {}, h("h3", {}, ltr(p.plan)), h("span.sub", {}, ltr(p.number))), h("span.cap", {}, s.renews(date(p.renews, lang)))),
    choice("seg", s.used, ["data", "minutes", "sms"].map(id => ({ id })), "data", i => s[i.id], i => draw(i.id)),
    box, note,
    h("div.btns", {}, btn(s.whatUses, "second", () => ask(s.askWhy)), btn(s.addData, p.runs_out_early ? "primary" : "second", () => ask(s.askAdd))));
  out.classList.add("quota");
  return out;
}

function usage_history(p, { lang }) {
  const s = t(lang), keys = ["video", "social", "other"], max = p.peak.total * 1.06;
  const g = n => [ltr(num(n)), ` ${s.gb}`];
  const read = h("div", { "aria-live": "polite" });
  let on = null;
  const show = d => {
    const src = d || Object.fromEntries([...keys.map(k => [k, Math.round(p.days.reduce((a, x) => a + x[k], 0) * 10) / 10]), ["total", p.total]]);
    read.replaceChildren(h("div.tile", {}, row(h("b", {}, d ? `${weekday(d.date, lang)} ${date(d.date, lang)}` : s.allDays), h("b", {}, g(src.total))),
      keys.map(k => row(h("span", {}, h(`i.key.k-${k}`), s[k]), g(src[k])))));
  };
  const H = 148;
  const days = p.days.map(d => {
    const b = h("button.day", { "aria-pressed": "false", "aria-label": `${weekday(d.date, lang)}: ${d.total} ${s.gb}`, onclick() {
      on = on === d ? null : d;
      days.forEach(x => x.setAttribute("aria-pressed", String(x === b && !!on)));
      show(on);
    } }, d === p.peak || d.date === p.peak.date ? h("span.v", {}, g(d.total)) : null,
      h("span.empty"), [...keys].reverse().map(k => { const i = h(`i.k-${k}`); i.style.height = `${d[k] / max * H}px`; return i; }),
      h("span.d", {}, weekday(d.date, lang).slice(0, lang === "ar" ? 9 : 3)));
    return b;
  });
  const avg = h("div.avg", {}, h("span", {}, s.avg(`${num(p.average)} ${s.gb}`)));
  avg.style.bottom = `${p.average / max * H}px`;
  show(null);
  const table = h("details", {}, h("summary", {}, s.asTable), h("div.table", {}, h("table", {},
    h("tr", {}, [s.day, ...keys.map(k => s[k]), s.total].map(x => h("th", {}, x))),
    p.days.map(d => h("tr", {}, h("th", {}, weekday(d.date, lang)), [...keys, "total"].map(k => h("td", {}, ltr(num(d[k])))))))));
  return card(s.last7, h("div.stack", {}, h("h3", {}, s.last7), h("span.cap", {}, s.tapDay)), h("div.viz", {}, days, avg), read, table);
}

function bill(p, { lang, ask, propose }) {
  const s = t(lang), m = x => amt(money(x, lang)), slot = h("div");
  const pay = btn(s.payBill, "primary", () => guarded(pay, slot, lang, () => propose("pay_bill", {}, () => pay.remove())));
  const autopay = h("button.band", { onclick: () => guarded(autopay, slot, lang, () => propose("autopay", {}, () => autopay.replaceWith(h("div.band", {}, icon("tick-circle"), h("span", {}, s.autopayOn))))) }, h("span", {}, s.autopaySet), icon("chevron", "sm flip"));
  return card(s.bill,
    h("div.head", {}, h("div.stack", {}, h("span.sub", {}, s.bill), h("span.big", {}, m(p.total))),
      p.paid ? h("span.badge.ok", {}, s.paid) : h("span.cap", {}, s.due(date(p.due, lang)))),
    p.change > 0 && !p.paid ? alertBox("", "info", s.moreThan(money(p.change, lang))) : null,
    h("div.tile", {}, h("div.rows", {},
      p.lines.map(l => row(h("span.stack", {}, h("span", {}, l.name[lang]), l.detail ? h("span.cap", {}, l.detail[lang]) : null, l.new ? h("span", {}, h("span.badge", {}, s.newItem)) : null), m(l.amount))),
      row(s.vat, m(p.vat)), row(s.total, m(p.total), "total"), row(h("span.sub", {}, s.lastMonth), h("span.sub", {}, m(p.previous_total))))),
    slot, h("div.btns.col", {}, p.paid ? null : pay, btn(s.pastBills, "second", () => ask(s.askPast))),
    p.autopay ? h("div.band", {}, icon("tick-circle"), h("span", {}, s.autopayOn)) : autopay);
}

function plans(p, { lang, propose }) {
  const s = t(lang), cur = p.plans.find(x => x.id === p.current), body = h("div"), slot = h("div");
  const others = p.plans.filter(x => x !== cur);
  let sel = others.find(x => x.id === p.focus) || others[0];
  const go = btn("", "primary", () => guarded(go, slot, lang, () => propose("change_plan", { plan_id: sel.id }, () => go.remove())), "lg");
  go.style.flex = "none";
  const draw = () => {
    const r = (label, f) => h("tr", {}, h("th", { scope: "row" }, label), h("td", {}, f(cur)), h("td", {}, f(sel)));
    body.replaceChildren(h("table.cmp", {},
      h("thead", {}, h("tr", {}, h("th", {}, h("span.sr", {}, s.comparePlans)), h("th", { scope: "col" }, s.current), h("th", { scope: "col" }, ltr(sel.name)))),
      h("tbody", {}, r(s.data, x => [ltr(num(x.data_gb)), ` ${s.gb}`]), r(s.minutes, x => ltr(num(x.minutes))), r(s.sms, x => ltr(num(x.sms))), r(s.price, x => amt(money(x.price, lang))), r(s.perk, x => x.perk[lang]))));
    go.replaceChildren(plus(s.moveTo(sel.name))); go.hidden = sel.id === p.next;
    slot.replaceChildren(p.next ? alertBox("ok", "tick-circle", s.booked(p.plans.find(x => x.id === p.next).name, date(p.renews, lang))) : "");
  };
  draw();
  return card(s.comparePlans, h("div.stack", {}, h("h3", {}, s.comparePlans), h("span.cap", {}, s.beforeVat)),
    choice("seg", s.comparePlans, others, sel.id, x => ltr(x.name), x => { sel = x; draw(); }), body, slot, go);
}

function addons(p, { lang, propose }) {
  const s = t(lang), sel = new Set(p.focus ? [p.focus] : []), slot = h("div"), sum = h("span");
  const go = btn(s.cont, "primary", () => guarded(go, slot, lang, () => propose("buy_addons", { item_ids: [...sel] }, () => go.remove())), "lg");
  go.style.flex = "none";
  const draw = () => {
    const sub = p.items.filter(i => sel.has(i.id)).reduce((a, i) => a + i.price, 0);
    sum.replaceChildren(amt(money(sub + Math.floor((sub * p.vat_percent + 50) / 100), lang)));   // display only; the server prices the request
    go.disabled = !sel.size; go.textContent = sel.size ? s.cont : s.pickOne;
  };
  draw();
  return card(s.addons, h("div.stack", {}, h("h3", {}, s.addons), h("span.cap", {}, s.untilRenew(date(p.renews, lang)), " · ", s.beforeVat)),
    h("div.opts", {}, p.items.map(i => {
      const b = h("button.opt", { role: "checkbox", "aria-checked": String(sel.has(i.id)), onclick() {
        sel.has(i.id) ? sel.delete(i.id) : sel.add(i.id); b.setAttribute("aria-checked", String(sel.has(i.id))); draw();
      } }, h("span.box", {}, icon("tick")), h("span.stack", {}, h("span.name", {}, i.name[lang], i.badge ? h("span.badge.bold", {}, i.badge[lang]) : null), h("span.cap", {}, i.desc[lang])), h("span.price", {}, amt(money(i.price, lang))));
      return b;
    })), h("div.row.total", {}, h("span", {}, s.chosen), sum), slot, go);
}

function roaming(p, { lang, propose }) {
  const s = t(lang), slot = h("div"), list = h("div");
  if (p.active) return card(s.roaming, h("h3", {}, s.roaming), alertBox("ok", "tick-circle", s.roamingOn));
  let c = p.countries.find(x => x.id === p.focus), b;
  const go = btn(s.cont, "primary", () => guarded(go, slot, lang, () => propose("buy_roaming", { country_id: c.id, bundle_id: b.id }, () => go.remove())), "lg");
  go.style.flex = "none";
  const draw = () => {
    b = c.bundles[0];
    list.replaceChildren(choice("opts", s.roaming, c.bundles, b.id, x => [h("span.box.round"), h("span.stack", {}, h("span.name", {}, s.days(x.days)), h("span.cap", {}, s.bundle(x.data_gb, x.minutes))), h("span.price", {}, amt(money(x.price, lang)))], x => { b = x; }, "opt"));
  };
  draw();
  return card(s.roaming, h("div.stack", {}, h("h3", {}, s.where), h("span.cap", {}, s.beforeVat)),
    choice("chips", s.where, p.countries, c.id, x => x.name[lang], x => { c = x; draw(); }, "chip"), list, slot, go);
}

function network(p, { lang, ask, propose }) {
  const s = t(lang), body = h("div.stack");
  body.style.gap = "16px";
  const draw = a => {
    const slot = h("div"), bad = a.status !== "ok";
    const go = btn(s.textMe, "primary", () => guarded(go, slot, lang, () => propose("outage_alert", { area_id: a.id }, () => go.remove())));
    body.replaceChildren(...[
      bad ? alertBox("warn", "signal", a.note[lang], " ", s.fix(a.fix_hours)) : null,
      h("div.tile", {}, [["data", s.mobile], ["calls", s.calls], ["home", s.home]].map(([k, l]) => h("div.row", {}, h("span", {}, l), h(`span.badge.${a.services[k] === "ok" ? "ok" : "warn"}`, {}, s[a.services[k]])))),
      slot, h("div.btns", {}, btn(s.person, "second", () => ask(s.askPerson)), bad ? (p.alerts.includes(a.id) ? h("p.sub", {}, s.willText) : go) : null)].filter(Boolean));
  };
  draw(p.areas.find(a => a.id === p.focus));
  return card(s.network, h("h3", {}, s.network), choice("chips", s.network, p.areas, p.focus, a => a.name[lang], draw, "chip"), body);
}

function bill_history(p, { lang }) {
  const s = t(lang), max = Math.max(...p.months.map(x => x.total)) * 1.06, H = 148, m = x => amt(money(x, lang)), read = h("div.tile", { "aria-live": "polite" });
  let on = p.months[p.months.length - 1];
  const show = () => read.replaceChildren(row(h("b", {}, month(on.month, lang)), h("b", {}, m(on.total))), row(h("span.sub", {}, on.note ? on.note[lang] : s.noChange), ""));
  const bars = p.months.map(x => {
    const fill = h("i.k-bill"); fill.style.height = `${x.total / max * H}px`;
    const b = h("button.day", { "aria-pressed": String(x === on), "aria-label": `${month(x.month, lang)}: ${money(x.total, lang)}`, onclick() { on = x; bars.forEach(y => y.setAttribute("aria-pressed", String(y === b))); show(); } },
      x.month === p.highest ? h("span.v", {}, ltr(num(Math.round(x.total / 100)))) : null, h("span.empty"), fill, h("span.d", {}, month(x.month, lang, "short")));
    return b;
  });
  const usual = h("div.avg", {}, h("span", {}, s.usual));
  usual.style.bottom = `${p.usual / max * H}px`;
  show();
  return card(s.last6, h("div.stack", {}, h("h3", {}, s.last6), h("span.cap", {}, s.tapMonth)), h("div.viz.one", {}, bars, usual), read,
    h("details", {}, h("summary", {}, s.asTable), h("div.table", {}, h("table", {}, h("tr", {}, h("th", {}, s.month), h("th", {}, s.amount)), p.months.map(x => h("tr", {}, h("th", {}, month(x.month, lang)), h("td", {}, m(x.total))))))));
}

function services(p, { lang, propose }) {
  const s = t(lang), slot = h("div"), sum = h("span"), list = h("div.opts");
  const draw = () => {
    sum.replaceChildren(amt(money(p.items.filter(i => !i.stopped).reduce((a, i) => a + i.price, 0), lang)));
    list.replaceChildren(...p.items.map(i => {
      const stop = h("button.btn.second.sm", { "aria-label": `${s.stopIt}: ${i.name[lang]}`, onclick: () => guarded(stop, slot, lang, () => propose("stop_service", { service_id: i.id }, () => { i.stopped = true; draw(); })) }, s.stopIt);
      return h(`div.opt${i.stopped ? ".off" : ""}`, {}, h("span.stack", {}, h("span.name", {}, i.name[lang]), h("span.cap", {}, i.desc[lang]),
        i.price ? h("span.cap", {}, amt(money(i.price, lang)), " · ", s.since(date(i.since, lang))) : null),
        i.stopped ? h("span.badge", {}, s.stopped) : i.price ? stop : h("span.badge.ok", {}, s.included));
    }));
  };
  draw();
  return card(s.services, h("div.stack", {}, h("h3", {}, s.services), h("span.cap", {}, s.servicesSub)), list, slot, h("div.row.total", {}, h("span", {}, s.aMonth), sum));
}

function send_data(p, { lang, propose }) {
  const s = t(lang), slot = h("div"), keep = h("b");
  if (!p.sizes.length) return card(s.sendData, h("h3", {}, s.sendData), alertBox("warn", "info", s.noneToSend));
  let c = p.contacts.find(x => x.id === p.focus), gb = p.sizes[0];
  const draw = () => keep.replaceChildren(ltr(num(Math.round((p.left_gb - gb) * 10) / 10)), ` ${s.gb}`);
  draw();
  const go = btn(s.cont, "primary", () => guarded(go, slot, lang, () => propose("send_data", { contact_id: c.id, gb }, () => go.remove())), "lg");
  go.style.flex = "none";
  return card(s.sendData, h("h3", {}, s.who),
    choice("people", s.who, p.contacts, c.id, x => [h("span.av", { "aria-hidden": "true" }, [...x.name[lang]][0]), h("span.name", {}, x.name[lang]), h("span.cap", {}, ltr(x.number.slice(-4)))], x => { c = x; }, "person"),
    h("div.stack", {}, h("span.sub", {}, s.howMuch), choice("sizes", s.howMuch, p.sizes.map(id => ({ id })), gb, x => [ltr(x.id), ` ${s.gb}`], x => { gb = x.id; draw(); }, "chip")),
    h("div.tile", {}, row(s.youKeep, keep)), slot, go);
}

function rewards(p, { lang, propose }) {
  const s = t(lang), slot = h("div");
  let r = p.items.find(x => x.id === p.focus);
  const go = btn(r ? s.cont : s.pickReward, "primary", () => guarded(go, slot, lang, () => propose("redeem_reward", { reward_id: r.id }, () => go.remove())), "lg");
  go.style.flex = "none"; go.disabled = !r;
  return card(s.rewards, h("div.points", {}, h("div.stack", {}, h("span.sub", {}, s.rewards), h("span.big", {}, ltr(num(p.points)))), art("rewards", 72)),
    choice("opts", s.rewards, p.items, p.focus, x => {
      const bar = h("span.bar", { "aria-hidden": "true" }, h("i")); bar.firstChild.style.width = `${Math.min(100, p.points / x.points * 100)}%`;
      return [h("span.box.round"), h("span.stack", {}, h("span.name", {}, x.name[lang]), x.missing ? [bar, h("span.cap", {}, s.morePts(num(x.missing)))] : h("span.cap", {}, x.desc[lang])), h("span.price", {}, s.points(num(x.points)))];
    }, x => { r = x; }, "opt"), slot, go);
}

function sim(p, { lang, ask, propose }) {
  const s = t(lang), slot = h("div"), off = p.status === "blocked", code = h("span", {}, ltr("•••• ••••"));
  let open = false;
  const eye = h("button.link", { onclick() { open = !open; code.replaceChildren(ltr(open ? p.puk.replace(/(\d{4})(?=\d)/, "$1 ") : "•••• ••••")); eye.textContent = open ? s.hide : s.show; } }, s.show);
  const act = btn(off ? s.unblock : s.block, off ? "primary" : "second", () => guarded(act, slot, lang, () => propose(off ? "restore_line" : "suspend_line", {}, () => act.remove())), "lg");
  act.style.flex = "none";
  return card(s.sim, h("div.points.plain", {}, h("div.stack", {}, h("h3", {}, s.sim), h("span", {}, h(`span.badge.${off ? "warn" : "ok"}`, {}, off ? s.blocked : s.active))), art("sim", 72)),
    h("div.tile", {}, row(s.number, ltr(p.number)), row(s.simType, ltr(p.type)), row(s.puk, [code, " ", eye], "mid")), slot, act);
}

function slider(label, hint, lang, onDone) {
  const knob = h("div.knob", { role: "slider", tabindex: 0, "aria-label": `${label}. ${hint}`, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": 0 }, icon("chevron", "flip"));
  const el = h("div.slide", {}, h("div.fill"), h("div.lbl", {}, label), knob);
  let p = 0, from = null, busy = false;
  const set = v => { p = Math.min(1, Math.max(0, v)); el.style.setProperty("--p", p); knob.setAttribute("aria-valuenow", Math.round(p * 100)); };
  // Change the picture, not the element: iOS drops the next tap if what the finger is on is replaced
  const face = name => knob.firstChild.style.setProperty("--i", `url(${asset(`icons/${name}.svg`)})`);
  const finish = async () => {
    if (busy) return;
    busy = true; set(1); face("tick"); el.classList.add("done"); el.querySelector(".lbl").textContent = t(lang).working;
    // Let the finger lift, and the full bar show, before the card changes
    await new Promise(r => setTimeout(r, 350));
    if (!await onDone()) { busy = false; el.classList.remove("done"); el.querySelector(".lbl").textContent = label; face("chevron"); set(0); }
  };
  const rtl = () => getComputedStyle(el).direction === "rtl" ? -1 : 1;
  knob.addEventListener("pointerdown", e => { if (busy) return; knob.setPointerCapture(e.pointerId); from = e.clientX; el.classList.add("drag"); });
  knob.addEventListener("pointermove", e => { if (from != null) set((e.clientX - from) * rtl() / (el.clientWidth - 48)); });
  const up = ok => () => { if (from == null) return; from = null; el.classList.remove("drag"); ok && p > .92 ? finish() : set(0); };
  knob.addEventListener("pointerup", up(true)); knob.addEventListener("pointercancel", up(false));
  knob.addEventListener("keydown", e => {
    if (busy) return;
    const d = { ArrowRight: rtl(), ArrowLeft: -rtl() }[e.key];
    if (d) { e.preventDefault(); set(p + d * .1); if (p > .99) finish(); }
    if (e.key === "Enter") { e.preventDefault(); finish(); }
  });
  return el;
}

// Whether the last input was a touch rather than a keyboard.
let touched = false;
addEventListener("pointerdown", e => { touched = e.pointerType !== "mouse"; }, true);
addEventListener("keydown", () => { touched = false; }, true);

function confirm(p, { lang, onDone, ask, reveal }) {
  const s = t(lang), m = x => amt(money(x, lang)), slot = h("div");
  let method = p.methods?.[0].id;
  const el = card(p.title[lang]);
  const done = async () => {
    slot.replaceChildren();
    try {
      const r = await api("/api/confirm", { action_id: p.action_id, method });
      onDone?.(); const next = receipt(r, { lang, ask }); const keys = el.contains(document.activeElement) && !touched; el.replaceWith(next);
      // Only for keyboard users: after a touch, moving focus makes iOS drop the next tap
      if (keys) { next.tabIndex = -1; next.focus({ preventScroll: true }); }
      reveal?.(next); native(p.kind === "pay_bill" ? "paid" : "success");
      return true;
    } catch (e) { native("error"); slot.replaceChildren(alertBox("err", "info", e.text?.[lang] || s.err.server)); return false; }
  };
  const cancel = h("button.link", { onclick: async () => {
    await api("/api/cancel", { action_id: p.action_id }).catch(() => {});
    el.replaceChildren(h("p.sub", {}, s.cancelled));
  } }, s.cancel);
  const ok = p.charge ? slider(p.cta[lang], s.slideHint, lang, done) : btn(p.cta[lang], "primary", async () => { ok.disabled = true; if (!await done()) ok.disabled = false; }, "lg");
  if (!p.charge) ok.style.flex = "none";
  el.append(...[h("h3", {}, p.title[lang]), p.rows.length || p.total != null ? h("div.tile", {}, lines(p, lang, m)) : null,
    p.methods ? h("div.stack", {}, h("span.sub", {}, s.payWith), choice("opts", s.payWith, p.methods, method, x => [h("span.box.round"), h("span.stack", {}, h("span.name", {}, x.name[lang]), h("span.cap", {}, x.detail[lang]))], x => { method = x.id; }, "opt")) : null,
    p.note ? h("p.cap", {}, p.note[lang], ".") : null, slot, ok, cancel].filter(Boolean));
  return el;
}

// `brief` leaves out what a success card already says in its headline.
function lines(p, lang, m, brief) {
  const s = t(lang);
  return h("div.rows", {}, p.rows.map(r => row(r.name[lang], r.amount != null ? m(r.amount) : r.number ? ltr(r.number) : r.text[lang])),
    p.starts && !brief ? row(s.starts, date(p.starts, lang)) : null,
    p.total != null ? [p.rows.length === 1 && p.rows[0].amount === p.subtotal ? null : row(s.subtotal, m(p.subtotal)), row(s.vat, m(p.vat)), row(s.total, m(p.total), "total")] : null);
}

// Counts a figure from its old value to its new one, so the change itself is visible.
function countUp(el, from, to) {
  const dp = Number.isInteger(from) && Number.isInteger(to) ? 0 : 1, put = v => { el.textContent = num(Number(v.toFixed(dp))); };
  if (matchMedia("(prefers-reduced-motion:reduce)").matches || document.hidden) return put(to);
  put(from);
  const t0 = performance.now() + 450;
  const step = now => { const k = Math.min(1, Math.max(0, (now - t0) / 800)); put(k === 1 ? to : from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1 && el.isConnected !== false) requestAnimationFrame(step); };
  requestAnimationFrame(step);
  setTimeout(() => put(to), 1600);     // background tabs pause animation frames; always land on the real figure
}

// What the customer has now, large, then the record of it, then what they might do next.
function receipt(p, { lang, ask }) {
  const s = t(lang), m = x => amt(money(x, lang)), k = p.meter;
  let main = null, sub = null;
  if (k) {
    const n = h("bdi", { dir: "ltr", class: "num" }), unit = k.kind === "data" ? s.gb : s.min, bar = h("span.bar", { "aria-hidden": "true" }, h("i"));
    countUp(n, k.before, k.left);
    bar.firstChild.style.width = `${Math.min(100, k.left / k.total * 100)}%`; bar.firstChild.style.setProperty("--from", `${Math.min(100, k.before / k.total * 100)}%`);
    main = h("div.hero-num", {}, n, " ", h("small", {}, unit));
    sub = [h("span.sub", {}, (k.left > k.before ? s.upFrom : s.downFrom)(num(k.before), unit)), bar];
  } else {
    const line = p.wait_minutes ? s.wait(p.wait_minutes) : p.headline?.[lang] || p.method?.name[lang];
    main = line ? h(`div.${p.kind === "pay_bill" ? "hero-num" : "hero-line"}`, {}, amt(line)) : null;
    if (main && p.kind !== "pay_bill") main.firstChild.className = "";
    sub = p.kind === "autopay" ? h("span.sub", {}, s.paysWith) : p.starts ? h("span.sub", {}, s.startsOn(date(p.starts, lang))) : p.kind === "pay_bill" ? h("span.sub", {}, `${s.paidWith} ${p.method.name[lang]}`) : null;
  }
  const next = s.nextFor[p.kind] || [];
  const out = card(p.title[lang],
    h("div.win", {}, h("div.burst", { "aria-hidden": "true" }, h("i"), h("i"), h("b"), art("success", 96)), h("h3", {}, p.title[lang]), main, sub),
    h("div.tile", {}, lines(p, lang, m, true), row(s.when, time(p.at, lang)), row(s.ref, ltr(p.ref))),
    p.note && p.kind !== "pay_bill" ? h("p.cap", {}, p.note[lang], ".") : null,
    ask && next.length ? h("div.stack.next", {}, h("span.sub", {}, s.next), h("div.replies", {}, next.map(q => h("button.chip", { onclick: () => ask(q) }, q)))) : null);
  out.classList.add("success");
  if (["suspend_line", "autopay_off"].includes(p.kind)) out.classList.add("calm");   // done, but nothing to celebrate
  return out;
}

const CATALOGUE = { usage, usage_history, bill, plans, addons, roaming, network, bill_history, services, send_data, rewards, sim, confirm };
export const render = (name, props, ctx) => CATALOGUE[name]?.(props, ctx);
