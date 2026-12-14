// Erzeugt die Android-Ressourcen (Symbole, Mitteilungs-Symbol, Startbild) aus den SVGs in icons/.
// Einmalig lokal ausführen: node native/make-res.js  (braucht Playwright/Chromium)
const fs = require("fs"), path = require("path"), { chromium } = require("playwright");
const root = path.join(__dirname, ".."), out = path.join(__dirname, "res");
const svg = f => fs.readFileSync(path.join(root, "icons", f), "utf8");
const mask = svg("maskable.svg"), fg = mask.replace(/<rect width="512" height="512" fill="#ffffff"\/>/, "<g transform=\"translate(256 256) scale(0.72) translate(-256 -260)\">").replace("</svg>", "</g></svg>"), icon = svg("icon.svg"), badge = svg("badge.svg");
const round = mask.replace('<rect width="512" height="512" fill="#ffffff"/>', '<circle cx="256" cy="256" r="256" fill="#ffffff"/>');
const D = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  async function png(src, size, file) {
    await p.setViewportSize({ width: size, height: size });
    await p.setContent(`<html><body style="margin:0;background:transparent">${src.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await p.screenshot({ path: file, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
  }
  for (const [d, f] of Object.entries(D)) {
    await png(icon, 48 * f, `${out}/mipmap-${d}/ic_launcher.png`);
    await png(round, 48 * f, `${out}/mipmap-${d}/ic_launcher_round.png`);
    await png(fg, 108 * f, `${out}/mipmap-${d}/ic_launcher_foreground.png`);
    await png(badge, 24 * f, `${out}/drawable-${d}/ic_stat_lage.png`);
  }
  await png(round, 288, `${out}/drawable-nodpi/splash_icon.png`);
  await b.close();
  console.log("fertig");
})();
