/* SecNews: jeden Tag ein wichtiges Cybersecurity-Thema.
   Die Texte liegen als JSON im Repo (news/), die App lädt sie und merkt sich die zuletzt geladenen. */
"use strict";
const $ = s => document.querySelector(s);
const NAT = window.CLNative || null;               // Android-Hülle (siehe native/patch-android.js)
const CAP = window.Capacitor && window.Capacitor.Plugins;
const BASE = window.CL_DATA;
const FARBE = { Schwachstelle: "var(--rot)", Angriff: "var(--rot)", Vorfall: "var(--ocker)", "Recht & Politik": "var(--ocker)", Abwehr: "var(--acc)", "Neue Technologie": "var(--gruen)", Schlagzeile: "var(--muted)" };
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

let tage = [], pos = 0, lage = null, fehler = false;

if (NAT && NAT.top) document.documentElement.style.setProperty("--sat", NAT.top() + "px");

const cache = {
  get: k => { try { return JSON.parse(localStorage.getItem("cl:" + k)); } catch (e) { return null; } },
  set: (k, v) => { try { localStorage.setItem("cl:" + k, JSON.stringify(v)); } catch (e) {} }
};

async function holen(datei) {
  const r = await fetch(BASE + datei + "?t=" + Date.now(), { cache: "no-store" });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}

async function laden(neu) {
  fehler = false;
  try {
    const ix = await holen("index.json");
    tage = (ix.tage || []).slice().sort().reverse();
    cache.set("index", tage);
  } catch (e) { tage = cache.get("index") || []; fehler = true; }
  if (neu) pos = 0;
  await zeigeTag();
}

async function zeigeTag() {
  const d = tage[pos];
  lage = d ? cache.get(d) : null;
  render();
  if (!d) return;
  if (!lage || pos === 0) {
    try { lage = await holen(d + ".json"); cache.set(d, lage); } catch (e) { fehler = true; }
    render();
  }
}

function datumLang(d) {
  const x = new Date(d + "T12:00:00");
  const heute = new Date(); heute.setHours(12, 0, 0, 0);
  const diff = Math.round((heute - x) / 864e5);
  const t = x.toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" });
  return diff === 0 ? "Heute, " + t.split(", ")[1] : diff === 1 ? "Gestern, " + t.split(", ")[1] : t;
}
function zeit(z) {
  if (!z) return "";
  if (/^\d{4}-\d\d-\d\d$/.test(z)) return new Date(z + "T12:00:00").toLocaleDateString("de-DE", { day: "numeric", month: "numeric", year: "numeric" });
  const x = new Date(z);
  return x.toLocaleDateString("de-DE", { day: "numeric", month: "numeric", year: "numeric" }) + ", " + x.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" }) + " Uhr";
}

const ICON = {
  links: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
  rechts: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
  glocke: '<svg viewBox="0 0 24 24"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>'
};

function render() {
  const app = $("#app");
  const kopf = `<div class="top">
    <button class="ic f" id="alt" ${pos >= tage.length - 1 ? "disabled" : ""} aria-label="Früherer Tag">${ICON.links}</button>
    <div class="day">${tage[pos] ? esc(datumLang(tage[pos])) : ""}</div>
    <button class="ic f" id="neu" ${pos <= 0 ? "disabled" : ""} aria-label="Späterer Tag">${ICON.rechts}</button>
    <button class="ic f" id="einst" aria-label="Mitteilung">${ICON.glocke}</button>
  </div>`;
  if (!lage) {
    app.innerHTML = kopf + `<div class="empty">${fehler ? "Keine Verbindung.<br>Ziehe nach unten oder öffne die App später noch einmal." : "Lädt …"}</div>`;
  } else {
    const L = lage;
    app.innerHTML = kopf + `
      <div class="art" style="--c:${FARBE[L.art] || "var(--gruen)"}">${esc(L.art || "Thema des Tages")}</div>
      <h1>${esc(L.thema)}</h1>
      <div class="kurz">${esc(L.kurz)}</div>
      ${(L.fakten || []).length ? `<div class="fakten">${L.fakten.map((f, i) => `<div class="fakt" style="--c:${FEDER[(i + 1) % 4]}"><div class="k">${esc(f.k)}</div><div class="v">${esc(f.v)}</div></div>`).join("")}</div>` : ""}
      ${(L.abschnitte || []).map(abschnitt).join("")}
      <div class="quellen"><h2>Quellen</h2>
        ${(L.quellen || []).map((q, i) => `<button class="q" data-i="${i}"><span class="av" style="background:${FEDER[i % 4]}">${esc(String(q.name).trim().charAt(0))}</span><span class="qt"><span class="n">${esc(q.name)}<span>${esc(zeit(q.zeit))}</span></span><span class="t">${esc(q.titel)}</span></span><svg class="ext" viewBox="0 0 24 24"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg></button>`).join("")}
      </div>
      ${L.erstellt ? `<div class="stand">Zusammengefasst am ${esc(zeit(L.erstellt))}</div>` : ""}`;
    app.querySelectorAll(".q").forEach(b => b.onclick = () => oeffnen(L.quellen[+b.dataset.i].url));
    app.querySelectorAll(".beleg").forEach(b => b.onclick = () => b.dataset.ein ? toast("Schlussfolgerung, steht so nicht in den Quellen") : oeffnen(L.quellen[+b.dataset.q].url));
  }
  $("#alt").onclick = () => { if (pos < tage.length - 1) { pos++; scrollTo(0, 0); zeigeTag(); } };
  $("#neu").onclick = () => { if (pos > 0) { pos--; scrollTo(0, 0); zeigeTag(); } };
  $("#einst").onclick = einstellungen;
}

// Jeder Abschnitt hat eine eigene Feder-Farbe und ein Symbol
const ART = {
  "Lagebild":      { c: "#56b6b3", i: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2.5"/>' },
  "Grundlagen":    { c: "#4fb38c", i: '<path d="M4 6.5C6.5 5 9.5 5 12 6.5 14.5 5 17.5 5 20 6.5V19c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z"/><path d="M12 6.5V19"/>' },
  "Angriffsablauf":{ c: "#e27a92", i: '<path d="M13 3L5 13h6l-1 8 8-10h-6z"/>' },
  "Funktionsweise":{ c: "#e27a92", i: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>' },
  "Betroffene Systeme": { c: "#d6a440", i: '<rect x="4" y="4" width="16" height="6" rx="2"/><rect x="4" y="14" width="16" height="6" rx="2"/><path d="M8 7h.01M8 17h.01"/>' },
  "Maßnahmen":     { c: "#56b6b3", i: '<path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z"/><path d="M9 12l2 2 4-4"/>' },
  "Prüfungsrelevanz (CEH)": { c: "#f0f4f4", i: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2.5 9 2.5 12 0v-5"/><path d="M22 9v6"/>' }
};
const FEDER = ["#B58118", "#BE425F", "#23916A", "#1B8C91"];
const misch = t => { const n = FEDER.length - 1, x = t * n, i = Math.min(n - 1, Math.floor(x)), f = x - i;
  const h = c => [1, 3, 5].map(k => parseInt(c.slice(k, k + 2), 16)), a = h(FEDER[i]), b = h(FEDER[i + 1]);
  return "rgb(" + a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(",") + ")"; };
const saetze = t => String(t).split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ0-9])/).filter(Boolean);

// Belege: jede Aussage kann auf Quellen zeigen (q = Nummern in quellen) oder als eigene Einordnung markiert sein (e)
const T = x => typeof x === "string" ? x : (x && x.t) || "";
function belege(x) {
  if (!x || typeof x !== "object") return "";
  const qs = (x.q || []).map(i => lage && lage.quellen && lage.quellen[i] ? `<button class="beleg" data-q="${i}">${esc(lage.quellen[i].name)}</button>` : "").join("");
  const e = x.e ? `<button class="beleg ein" data-ein="1">Einordnung</button>` : "";
  return qs || e ? `<span class="belege">${qs}${e}</span>` : "";
}

function abschnitt(a) {
  const st = ART[a.titel] || { c: "#56b6b3", i: '<circle cx="12" cy="12" r="8"/>' };
  const kopf = `<h2 style="--c:${st.c}"><span class="si"><svg viewBox="0 0 24 24">${st.i}</svg></span>${esc(a.titel)}</h2>`;
  let x = "", cls = "abs";
  if (a.begriffe) {
    x = `<div class="karten">${a.begriffe.map(b => `<div class="karte"><div class="w">${esc(b.wort)}</div><div class="e">${esc(b.text)}</div></div>`).join("")}</div>`;
  } else if (a.schritte) {
    const n = a.schritte.length;
    x = `<ol class="schritte">${a.schritte.map((s, i) => { const t = T(s), m = String(t).match(/^([^:]{2,30}):\s*(.*)$/), c = misch(n > 1 ? i / (n - 1) : 0);
      return `<li style="--n:${c}"><span class="nr">${i + 1}</span>${m ? `<b>${esc(m[1])}</b><span>${esc(m[2])}</span>` : `<span>${esc(t)}</span>`}${belege(s)}</li>`; }).join("")}</ol>`;
  } else if (a.titel === "Maßnahmen" || a.punkte) {
    x = `<ul class="haken">${(a.punkte || saetze(a.text)).map(t => `<li><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span>${esc(T(t))}${belege(t)}</span></li>`).join("")}</ul>`;
  } else if (/CEH/.test(a.titel)) {
    cls += " ceh"; x = `<p>${esc(a.text)}</p>${belege(a)}`;
  } else if (a.titel === "Betroffene Systeme") {
    cls += " box"; x = `<p>${esc(a.text)}</p>${belege(a)}`;
  } else x = `<p>${esc(a.text)}</p>${belege(a)}`;
  return `<section class="${cls}" style="--c:${st.c}">${kopf}${x}</section>`;
}

function oeffnen(url) { if (NAT && NAT.open) NAT.open(url); else window.open(url, "_blank", "noopener"); }

function toast(t) { const e = $("#toast"); e.textContent = t; e.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => e.hidden = true, 2200); }

function einstellungen() {
  const on = NAT ? NAT.getOn() : true, t = NAT ? NAT.getTime() : "09:00";
  const s = $("#sheet");
  s.innerHTML = `<div class="grab"></div><h3>Mitteilung</h3>
    <div class="row">Täglich erinnern<button class="sw ${on ? "on" : ""}" id="sw" aria-label="Täglich erinnern"></button></div>
    <div class="row" id="zeitRow" ${on ? "" : "hidden"}>Uhrzeit<input type="time" class="time" id="zeit" value="${esc(t)}"></div>
    ${NAT ? '<button class="link" id="test">Mitteilung jetzt zeigen</button>' : ""}`;
  $("#sw").onclick = () => {
    const neu = !$("#sw").classList.contains("on");
    $("#sw").classList.toggle("on", neu); $("#zeitRow").hidden = !neu;
    if (NAT) NAT.setOn(neu);
  };
  $("#zeit").onchange = e => { if (NAT && e.target.value) { NAT.setTime(e.target.value); toast("Täglich um " + e.target.value + " Uhr"); } };
  if ($("#test")) $("#test").onclick = () => { NAT.test(); schliessen(); };
  s.hidden = false; $("#sheetBack").hidden = false;
  wischen(s);
}
function schliessen() { $("#sheet").hidden = true; $("#sheetBack").hidden = true; $("#sheet").style.transform = ""; }
$("#sheetBack").onclick = schliessen;

// Fenster per Runterschieben schließen (wie in MedTimer)
function wischen(el) {
  let y0 = null, dy = 0;
  el.ontouchstart = e => { y0 = e.touches[0].clientY; dy = 0; el.style.transition = "none"; };
  el.ontouchmove = e => { if (y0 == null) return; dy = Math.max(0, e.touches[0].clientY - y0); el.style.transform = `translateY(${dy}px)`; };
  el.ontouchend = () => { el.style.transition = ""; if (dy > 80) schliessen(); else el.style.transform = ""; y0 = null; };
}

// Seite nach unten ziehen = neu laden
(function ziehen() {
  let y0 = null;
  addEventListener("touchstart", e => { y0 = scrollY <= 0 && $("#sheet").hidden ? e.touches[0].clientY : null; }, { passive: true });
  addEventListener("touchend", e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 110) { toast("Aktualisiert"); laden(true); } y0 = null; });
})();

if (CAP && CAP.App) {
  CAP.App.addListener("resume", () => laden(true));
  CAP.App.addListener("backButton", () => {
    if (!$("#sheet").hidden) schliessen();
    else if (pos > 0) { pos = 0; zeigeTag(); }
    else CAP.App.exitApp();
  });
}

tage = cache.get("index") || [];
laden(true);
