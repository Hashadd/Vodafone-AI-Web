// Builds elements with textContent only: nothing from the server or model is ever parsed as HTML.
// Keeps the plus of "RED Elite+" after the name inside Arabic text.
export const plus = s => typeof s === "string" ? s.replace(/(RED \w+\+)(?!\u200E)/g, "$1\u200E") : s;
export function h(tag, attrs = {}, ...kids) {
  const [name, ...cls] = tag.split(".");
  const el = document.createElement(name || "div");
  if (cls.length) el.className = cls.join(" ");
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(9).filter(k => k != null && k !== false).map(plus));
  if (name === "button" && !attrs?.type) el.type = "button";
  return el;
}
// Works wherever the page is hosted, including inside a folder.
export const asset = path => new URL(`../assets/${path}`, import.meta.url).href;
export const icon = (name, cls = "") => {
  const i = h("i", { class: `ic ${cls}`.trim(), "aria-hidden": "true" });
  i.style.setProperty("--i", `url(${asset(`icons/${name}.svg`)})`);
  return i;
};
export const art = (name, size = 48, cls = "") => h("img", { src: asset(`art/${name}.png`), width: size, height: size, alt: "", class: cls || null, draggable: "false" });
export const ltr = s => h("bdi", { dir: "ltr", class: "num" }, String(s));
export const amt = s => h("bdi", { class: "num" }, s);

// Small Markdown subset for replies: paragraphs, bullets and bold.
export function prose(el, text) {
  const inline = s => s.split(/(\*\*[^*]+\*\*)/).map(p => p.startsWith("**") && p.endsWith("**") && p.length > 4 ? h("b", {}, p.slice(2, -2)) : p.replace(/\*\*/g, ""));
  el.replaceChildren(...text.split(/\n{2,}/).filter(p => p.trim()).map(p => {
    const lines = p.split("\n").filter(l => l.trim());
    return lines.every(l => /^\s*[-•*]\s/.test(l)) ? h("ul", {}, lines.map(l => h("li", {}, inline(l.replace(/^\s*[-•*]\s+/, ""))))) : h("p", {}, inline(p));
  }));
}
// Arrow keys move through a radio group, as they do with native radios.
export function radios(group) {
  const items = () => [...group.querySelectorAll('[role=radio]:not(:disabled)')];
  const sync = () => items().forEach(b => b.tabIndex = b.getAttribute("aria-checked") === "true" ? 0 : -1);
  group.addEventListener("keydown", e => {
    const rtl = getComputedStyle(group).direction === "rtl";
    const d = { ArrowDown: 1, ArrowUp: -1, ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[e.key];
    if (!d) return;
    e.preventDefault();
    const l = items(), n = (l.indexOf(document.activeElement) + d + l.length) % l.length;
    l[n].click(); items()[n].focus();
  });
  group.sync = sync; sync();
  return group;
}
// This is the standalone web version. The one inside the Ana Vodafone app shares this page and sets this to true.
export const IN_APP = false;
export const native = () => {};     // the app's haptics

// server/ only runs on this computer. Anywhere else (GitHub Pages), or with ?static, the page answers by itself.
const engine = !/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || new URLSearchParams(location.search).has("static") ? import("./engine.js").then(m => new m.Engine()) : null;

// One reply as a stream of events, from the engine or the server.
export async function* chat(text, signal) {
  if (engine) {
    for await (const ev of (await engine).chat(text)) { if (signal.aborted) throw new DOMException("stopped", "AbortError"); yield ev; }
    return;
  }
  const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }), signal });
  if (!r.ok) throw Object.assign(new Error("chat failed"), { status: r.status });
  const rd = r.body.getReader(), dec = new TextDecoder();
  for (let tail = "", chunk; !(chunk = await rd.read()).done;) {
    const parts = (tail + dec.decode(chunk.value, { stream: true })).split("\n\n");
    tail = parts.pop();
    for (const x of parts) if (x.startsWith("data: ")) yield JSON.parse(x.slice(6));
  }
}
export const api = async (path, body = {}) => {
  if (engine) return (await engine).call(path, body);
  const r = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error("request failed"), { text: d.message });
  return d;
};
