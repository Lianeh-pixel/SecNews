// Kopiert die App nach www/ für die Android-Hülle
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), www = path.join(root, "www");
fs.rmSync(www, { recursive: true, force: true });
for (const f of ["index.html", "style.css", "app.js", "config.js", "fonts", "icons"])
  fs.cpSync(path.join(root, f), path.join(www, f), { recursive: true });
console.log("www fertig");
