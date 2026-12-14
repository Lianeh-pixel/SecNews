// Rückfall ohne KI: Fehlt morgens das Thema des Tages, holt dieses Skript die RSS-Feeds
// seriöser Quellen, nimmt die Meldung, über die die meisten Quellen berichten, und
// speichert sie als news/JJJJ-MM-TT.json (gleicher Aufbau wie sonst, nur ohne Erklärteile).
// Aufruf: node tools/schlagzeile.js [--probe]   (--probe = nichts speichern, nur anzeigen)
"use strict";
const fs = require("fs"), path = require("path");
const NEWS = path.join(__dirname, "..", "news");
const PROBE = process.argv.includes("--probe");
const FEEDS = [
  { name: "heise Security", url: "https://www.heise.de/security/rss/news-atom.xml", de: true },
  { name: "BSI", url: "https://www.bsi.bund.de/SiteGlobals/Functions/RSSFeed/RSSNewsfeed/RSSNewsfeed.xml", de: true },
  { name: "SecurityWeek", url: "https://www.securityweek.com/feed/" },
  { name: "The Hacker News", url: "https://feeds.feedburner.com/TheHackersNews" },
  { name: "BleepingComputer", url: "https://www.bleepingcomputer.com/feed/" },
  { name: "The Record", url: "https://therecord.media/feed" },
  { name: "CISA", url: "https://www.cisa.gov/cybersecurity-advisories/all.xml" }
];

const heute = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());
const datei = path.join(NEWS, heute + ".json");

const ent = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const text = s => ent(ent(s || "")).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, "i")); return m ? m[1] : ""; };

function lesen(xml, feed) {
  const items = [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi)].map(m => m[0]);
  return items.map(x => {
    let link = text(tag(x, "link"));
    if (!link) { const m = x.match(/<link[^>]*href="([^"]+)"/i); link = m ? ent(m[1]) : ""; }
    const zeit = text(tag(x, "pubDate") || tag(x, "published") || tag(x, "updated") || tag(x, "dc:date"));
    const t = Date.parse(zeit);
    return { quelle: feed.name, de: !!feed.de, titel: text(tag(x, "title")), link, t: isNaN(t) ? 0 : t,
      text: text(tag(x, "description") || tag(x, "summary") || tag(x, "content")) };
  }).filter(i => i.titel && /^https?:/.test(i.link));
}

const STOP = new Set("the a an and or of in on for to with from by at as is are be new how why what after over into via its their this that your you de der die das und oder ein eine einer für mit von im in auf zu bei aus nach über wie neue neuer neues update updates security sicherheit attack attacks attackers hackers vulnerability vulnerabilities flaw flaws exploited exploit critical patch patches warns warnt lücke lücken sicherheitslücke sicherheitslücken data says report".split(" "));
const worte = s => new Set((s.toLowerCase().match(/[a-z0-9äöüß][a-z0-9äöüß.-]{2,}/g) || []).map(w => w.replace(/[.-]+$/, "")).filter(w => !STOP.has(w)));
const cves = s => new Set((s.match(/CVE-\d{4}-\d{4,}/gi) || []).map(c => c.toUpperCase()));

function verwandt(a, b) {
  for (const c of a.cv) if (b.cv.has(c)) return true;
  let n = 0; for (const w of a.w) if (b.w.has(w)) n++;
  return n >= 2;
}

function saetze(s, max) {
  const teile = s.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ])/); let out = "";
  for (const t of teile) { if ((out + " " + t).length > max && out) break; out = (out ? out + " " : "") + t; if (out.split(/[.!?](\s|$)/).length > 3) break; }
  return out.length > max + 80 ? out.slice(0, max).replace(/\s\S*$/, "") + " …" : out;
}

const iso = t => new Date(t).toISOString().replace(/\.\d+Z$/, "Z");

(async () => {
  if (!PROBE && fs.existsSync(datei)) { console.log("Thema für", heute, "ist schon da – nichts zu tun."); return; }
  const alle = [];
  for (const f of FEEDS) {
    try {
      const r = await fetch(f.url, { headers: { "User-Agent": "Mozilla/5.0 (SecNews-Feedreader)" }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      const it = lesen(await r.text(), f); alle.push(...it); console.log(f.name + ":", it.length, "Meldungen");
    } catch (e) { console.log(f.name + ": nicht erreichbar (" + e.message + ")"); }
  }
  const grenze = Date.now() - 36 * 3600e3;
  const neu = alle.filter(i => i.t >= grenze).map(i => ({ ...i, w: worte(i.titel), cv: cves(i.titel + " " + i.text) }));
  if (!neu.length) { console.log("Keine aktuellen Meldungen gefunden."); process.exitCode = PROBE ? 0 : 1; return; }

  // Punkte: wie viele ANDERE Quellen berichten über dasselbe (+ kleiner Bonus für CISA/aktive Ausnutzung)
  for (const a of neu) {
    a.gleich = neu.filter(b => b !== a && verwandt(a, b));
    const quellen = new Set(a.gleich.map(b => b.quelle)); quellen.delete(a.quelle);
    a.punkte = quellen.size * 10 + (/exploit|ausgenutzt|zero-day|0-day|ransomware/i.test(a.titel) ? 3 : 0) + (a.quelle === "CISA" ? 2 : 0) + (a.t - grenze) / 36e5 / 36;
  }
  neu.sort((a, b) => b.punkte - a.punkte);
  const top = neu[0];
  const gruppe = [top, ...top.gleich].sort((a, b) => b.t - a.t);
  const haupt = gruppe.find(i => i.de && i.text) || gruppe.find(i => i.text) || top;   // deutsche Quelle bevorzugt
  const quellen = []; const seen = new Set();
  for (const i of [haupt, ...gruppe]) { if (seen.has(i.link) || quellen.length >= 5) continue; seen.add(i.link); quellen.push({ name: i.quelle, titel: i.titel, url: i.link, zeit: iso(i.t) }); }

  const lage = {
    datum: heute, erstellt: iso(Date.now()), auto: true, art: "Schlagzeile",
    thema: haupt.titel,
    kurz: saetze(haupt.text || haupt.titel, 320),
    fakten: [...top.cv].slice(0, 2).map(c => ({ k: "CVE", v: c })),
    abschnitte: haupt.text && haupt.text.length > 340 ? [{ titel: "Lagebild", text: haupt.text.slice(0, 1200) }] : [],
    quellen
  };
  console.log(JSON.stringify(lage, null, 2));
  if (PROBE) return;
  fs.writeFileSync(datei, JSON.stringify(lage, null, 2) + "\n");
  fs.writeFileSync(path.join(NEWS, "latest.json"), JSON.stringify(lage, null, 2) + "\n");
  const ixf = path.join(NEWS, "index.json"), ix = JSON.parse(fs.readFileSync(ixf, "utf8"));
  ix.tage = [heute, ...(ix.tage || []).filter(d => d !== heute)].slice(0, 90);
  fs.writeFileSync(ixf, JSON.stringify(ix) + "\n");
  console.log("gespeichert:", path.basename(datei));
})();
