import { h, icon, art, amt, ltr, prose, api, chat, native, asset, IN_APP } from "./dom.js";
import { t, isArabic, money, num, date } from "./i18n.js";
import { render } from "./cards.js";

const $ = id => document.getElementById(id);
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch { } } };
// In the app, the phone's language, which the app passes in. On the web, the browser's until they switch it
let lang = (!IN_APP && store.get("ava-lang")) || (/^ar\b/i.test(new URLSearchParams(location.search).get("lang") || navigator.language) ? "ar" : "en");
// Light in the app until they choose dark, which is remembered
let theme = store.get("ava-theme") || (!IN_APP && matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light");
const calm = matchMedia("(prefers-reduced-motion:reduce)");
let me = { name: { en: "", ar: "" }, agent: "scripted", home: null }, running = null, stick = true;
const scroller = $("scroll"), bar = document.querySelector(".top"), thread = $("thread"), input = $("input"), send = $("send");

const setIcon = (el, name) => el.style.setProperty("--i", `url(${asset(`icons/${name}.svg`)})`);
document.querySelectorAll("[data-ic]").forEach(i => setIcon(i, i.dataset.ic));

function chrome() {
  const s = t(lang);
  document.documentElement.lang = lang; document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  document.documentElement.dataset.theme = theme;
  if (IN_APP) native(theme);     // for the status bar and the screen behind the page
  $("greeting").textContent = s.greeting(me.name[lang]);
  if (!$("hint").childElementCount) firstHint();
  input.setAttribute("aria-label", s.placeholder);
  $("new-chat").setAttribute("aria-label", s.newChat); $("new-chat").title = s.newChat;
  $("close").setAttribute("aria-label", s.close);
  $("lang").textContent = s.otherLang; $("lang").lang = lang === "ar" ? "en" : "ar"; $("lang").setAttribute("aria-label", s.otherLangLabel);
  $("theme").setAttribute("aria-label", theme === "dark" ? s.light : s.dark); setIcon($("theme").firstElementChild, theme === "dark" ? "sun" : "moon");
  starters();
  sendState();
}
// What the empty box says. On the home page it keeps changing to show what can be asked, rising in and out
// like the app's entrances (`ui.entrance`, `entrance.offsetY`) every `ambient.slideInterval`.
let hintAt = 0, hintTimer = 0;
function hint(text, move) {
  const old = $("hint").lastElementChild, now = h("span", {}, text);
  if (!move || !old) { $("hint").replaceChildren(now); return; }
  const y = calm.matches ? 0 : 28, how = { duration: 450, easing: "cubic-bezier(.2,.8,.2,1)" };
  $("hint").append(now);
  now.animate([{ opacity: 0, transform: `translateY(${y}px)` }, {}], how);
  old.animate([{}, { opacity: 0, transform: `translateY(${-y}px)` }], { ...how, fill: "forwards" }).finished.then(() => old.remove(), () => {});
}
function firstHint() {
  clearInterval(hintTimer); hintAt = 0; hint(t(lang).placeholder);
  hintTimer = setInterval(() => {
    const all = [t(lang).placeholder, ...t(lang).examples];
    if (!document.body.classList.contains("home") || document.body.inert || document.hidden || input.value || document.activeElement === input) return;
    hint(all[hintAt = (hintAt + 1) % all.length], true);
  }, 4000);
}
// The app switches the page on as it opens: start from the first sentence
new MutationObserver(firstHint).observe(document.body, { attributeFilter: ["inert"] });
document.addEventListener("visibilitychange", () => { if (!document.hidden) firstHint(); });

// Two live summaries of the line, then shortcuts. Both send an ordinary question.
function starters() {
  const s = t(lang).start, d = me.home;
  if (!d) return;
  const glance = (img, label, value, sub, q, warn, bar) => h("button.glance", { onclick: () => ask(q) }, art(img, 52),
    h("span.sub", {}, label), h("span.val", {}, value), bar != null ? h("span.bar", { "aria-hidden": "true" }, (() => { const b = h("i"); b.style.width = `${bar}%`; b.className = warn ? "warn" : ""; return b; })()) : null,
    h(`span.cap${warn ? ".warn" : ""}`, {}, sub));
  $("starters").replaceChildren(
    h("div.glances", {},
      glance("data", s.data, s.left(num(d.left)), d.early ? s.early(d.lasts) : s.fine(date(d.renews, lang)), s.askData, d.early, Math.min(100, d.left / d.total * 100)),
      glance("bill", s.bill, d.bill.paid ? s.billPaid : amt(money(d.bill.total, lang)), d.bill.paid ? s.nothing : t(lang).due(date(d.bill.due, lang)), s.askBill)),
    h("div.pills", { role: "group", "aria-label": s.more }, s.actions.map(([img, label, q]) => h("button.pill", { onclick: () => ask(q), "aria-label": q }, h("span.av", {}, art(img, 32)), label))));
}
function sendState() {
  send.disabled = !running && !input.value.trim();
  send.classList.toggle("busy", !!running);
  setIcon(send.firstElementChild, running ? "stop" : "arrow-up");
  send.setAttribute("aria-label", running ? t(lang).stop : t(lang).send);
}
// Glide to the newest question or card and stay with it as it grows, so the chat is seen sliding down.
// It stops at the top of the screen, so long answers read from the start. The spring is the app's
// `ui.reorder` (response 0.85, damping 0.85); it can be sent somewhere new halfway without a jolt.
const STIFFNESS = (2 * Math.PI / .85) ** 2, FRICTION = 2 * .85 * Math.sqrt(STIFFNESS);
let anchor = null, frame = 0, pos = 0, speed = 0, set = 0, then = 0;
const goal = () => Math.max(0, Math.min(anchor.offsetTop - bar.offsetHeight - 16, scroller.scrollHeight - scroller.clientHeight));
function glide(now) {
  frame = 0;
  if (!stick || !anchor?.isConnected) return;
  if (Math.abs(scroller.scrollTop - set) > 2) pos = scroller.scrollTop;     // the chat got shorter and the browser moved it
  const dt = Math.min((now - then) / 1000, 1 / 30), to = goal(); then = now;
  speed += (STIFFNESS * (to - pos) - FRICTION * speed) * dt; pos += speed * dt;
  const there = Math.abs(to - pos) < .5 && Math.abs(speed) < 8;
  scroller.scrollTop = there ? to : pos; set = scroller.scrollTop;
  if (!there) frame = requestAnimationFrame(glide);
}
const follow = () => {
  if (!stick || !anchor?.isConnected || frame) return;
  if (calm.matches || document.hidden) { scroller.scrollTop = goal(); return; }
  if (Math.abs(goal() - scroller.scrollTop) < 1) return;
  pos = set = scroller.scrollTop; speed = 0; then = performance.now(); frame = requestAnimationFrame(glide);
};
// Their own scrolling always wins
const letGo = () => { stick = false; };
for (const e of ["wheel", "touchmove"]) scroller.addEventListener(e, letGo, { passive: true });
scroller.addEventListener("keydown", e => { if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End)$/.test(e.key)) letGo(); });
scroller.addEventListener("mousedown", e => { if (e.target === scroller) letGo(); });     // the scroll bar
new ResizeObserver(follow).observe(thread);
// The chat runs beneath the text box, which grows with what they type
new ResizeObserver(() => document.documentElement.style.setProperty("--box", $("composer").offsetHeight + "px")).observe($("composer"));

// Scrolling down hides the header and scrolling up brings it back, as on Mobile data. The chat's own
// gliding leaves it showing, so Close is there whenever a new answer arrives.
let lastTop = 0;
scroller.addEventListener("scroll", () => {
  const top = Math.max(0, Math.min(scroller.scrollTop, scroller.scrollHeight - scroller.clientHeight));     // without the bounce at the ends
  if (stick || top < 60) document.body.classList.remove("away");
  else if (Math.abs(top - lastTop) < 6) return;
  else document.body.classList.toggle("away", top > lastTop);
  lastTop = top;
}, { passive: true });
bar.addEventListener("focusin", () => document.body.classList.remove("away"));

// The home page lifts away before the first answer arrives, instead of vanishing.
async function leaveHome() {
  if (!document.body.classList.contains("home")) return;
  const parts = [document.querySelector(".hero"), $("starters")];
  const out = calm.matches || document.hidden ? [] : parts.map(e => e.animate([{}, { opacity: 0, transform: "translateY(-28px)" }], { duration: 200, easing: "ease-in", fill: "forwards" }));
  if (out.length) await new Promise(r => setTimeout(r, 200));
  document.body.classList.remove("home", "arrive");
  hint(t(lang).placeholder);
  out.forEach(a => a.cancel());
}

// Bring something new into view, such as a success card replacing its confirmation.
function reveal(el) { anchor = el; stick = true; follow(); }

function turn(l) { const el = h("div.ava", { lang: l, dir: l === "ar" ? "rtl" : "ltr" }); thread.append(el); return el; }

async function propose(kind, args, l, onDone) {
  const view = await api("/api/propose", { kind, args });
  const el = anchor = turn(l);
  stick = true;
  el.append(render("confirm", view, { lang: l, onDone, ask, reveal }));
  follow();
}

async function ask(text) {
  text = text.trim();
  if (!text || running) return;
  const l = isArabic(text) ? "ar" : "en", s = t(l), ctx = { lang: l, ask, reveal, propose: (k, a, done) => propose(k, a, l, done) };
  const ctl = running = new AbortController();
  sendState();
  await leaveHome();
  if (ctl.signal.aborted) { if (running === ctl) running = null; sendState(); return; }
  thread.querySelectorAll(".replies").forEach(r => r.remove());
  thread.append(anchor = h("div.user", {}, h("span", { dir: "auto", lang: l }, text)));
  stick = true; input.value = ""; grow(); sendState();
  const el = turn(l), label = h("span", {}, s.status.think), busy = h("div.working", {}, h("img", { src: asset("vodafone.svg"), alt: "" }), label);
  el.append(busy);
  let p = null, buf = "", sugg = null;
  const fail = msg => busy.before(h("div.alert.err", {}, icon("info"), h("p", {}, msg)), h("div.replies", {}, h("button.chip", { onclick: () => ask(text) }, s.retry)));
  const on = ev => {
    if (ev.type === "text") { if (!p) { p = h("div.prose", { lang: l }); buf = ""; busy.before(p); } buf += ev.delta; prose(p, buf); }
    else if (ev.type === "break") p = null;
    else if (ev.type === "status") label.textContent = s.status[ev.key] || s.status.think;
    else if (ev.type === "card") { p = null; const c = render(ev.card, ev.props, ctx); if (c) busy.before(c); label.textContent = s.status.think; }
    else if (ev.type === "suggest") sugg = ev.items;
    else if (ev.type === "error") fail(s.err[ev.code] || s.err.server);
  };
  try {
    for await (const ev of chat(text, ctl.signal)) on(ev);
    if (sugg?.length) busy.before(h("div.replies", {}, sugg.map(q => h("button.chip", { onclick: () => ask(q) }, q))));
  } catch (e) {
    if (e.status === 401) await start().catch(() => {});
    if (ctl.signal.aborted) busy.before(h("p.sub", {}, s.stopped));
    else { console.error(e); fail(s.err.offline); }
  } finally {
    busy.remove();
    if (running === ctl) running = null;
    sendState();
  }
}

function grow() { if (!input.clientWidth) return; input.style.height = "auto"; input.style.height = input.scrollHeight + "px"; }
addEventListener("resize", grow);     // in the app the page loads before it has its real width
input.addEventListener("input", () => { grow(); sendState(); });
input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); if (!running) ask(input.value); } });
$("composer").addEventListener("submit", e => { e.preventDefault(); running ? running.abort() : ask(input.value); });
$("lang").addEventListener("click", () => { lang = lang === "ar" ? "en" : "ar"; store.set("ava-lang", lang); chrome(); firstHint(); });
$("theme").addEventListener("click", () => {
  theme = theme === "dark" ? "light" : "dark"; store.set("ava-theme", theme);
  if (document.startViewTransition && !calm.matches) document.startViewTransition(chrome); else chrome();     // a soft crossfade
});
async function home() {
  running?.abort(); const r = await api("/api/new-chat").catch(() => null);
  if (r) { me.home = r.home; starters(); }
  thread.replaceChildren(); document.body.classList.add("home"); firstHint();
  input.value = ""; input.blur(); grow(); sendState();
}
// In the app the keyboard would cover the suggestions, so it waits for a tap on the box
$("new-chat").addEventListener("click", async () => { document.body.classList.add("arrive"); await home(); if (!IN_APP) input.focus(); });
if (IN_APP) {
  document.documentElement.classList.add("in-app");
  $("close").addEventListener("click", () => native("close"));
  document.addEventListener("click", e => { const b = e.target.closest("button"); if (b && !b.disabled && b.id !== "close") native(b.closest("[role=radiogroup],[role=checkbox],.viz") ? "select" : "tap"); });
  window.VodafoneAI = { home, ask };
}
async function start() { me = await api("/api/session"); chrome(); }
chrome();
const ready = start().catch(e => console.error(e));
if (IN_APP) ready.then(() => { document.documentElement.classList.add("ready"); native("ready"); });
