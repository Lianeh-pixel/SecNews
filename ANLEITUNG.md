# Tägliche SecNews schreiben (Anleitung für die geplante Aufgabe)

Ziel: Jeden Morgen genau **ein** Thema, das in den Fachmedien gerade am wichtigsten ist, auf Deutsch, zum Lernen für die CEH-Prüfung.

## 1. Thema finden
- Quellen der letzten 24–48 Std. sichten: CISA (KEV, Advisories), BSI/CERT-Bund, heise Security, BleepingComputer, The Hacker News, SecurityWeek, The Record, Dark Reading, Hersteller-Blogs (Microsoft MSRC, Google TAG/Mandiant, Unit 42, Huntress, watchTowr).
- Wählen, was gerade die Schlagzeilen bestimmt. Abwechseln: Schwachstelle, Angriff (Kampagne/Gruppe), Vorfall (Datenleck, Ausfall), Neue Technologie (z. B. KI in der Abwehr, Post-Quanten-Kryptografie, Passkeys), Abwehr (neues Werkzeug/Verfahren), Recht & Politik (NIS2, CRA, Festnahmen). Nicht dasselbe Thema wie gestern, außer es gibt eine echte Weiterentwicklung (dann den neuen Stand erklären).
- Nur Fakten aus seriösen Quellen, mindestens 2 unabhängige Quellen, keine Spekulation. Eigene Worte, keine Übersetzung ganzer Absätze.

## 2. Datei schreiben: `news/JJJJ-MM-TT.json` (heutiges Datum, Europe/Berlin)
```json
{
  "datum": "JJJJ-MM-TT",
  "erstellt": "ISO-Zeit mit +01:00/+02:00",
  "art": "Schwachstelle | Angriff | Vorfall | Neue Technologie | Abwehr | Recht & Politik",
  "thema": "Sachlich-professioneller Titel, z. B. „NemesIIS (CVE-…): Remote Code Execution in ASP.NET wird aktiv ausgenutzt“",
  "kurz": "Genau 2–3 Sätze, die in der Mitteilung stehen: was, wen es betrifft, warum wichtig.",
  "fakten": [ { "k": "kurzer Begriff", "v": "Wert" } ],
  "abschnitte": [
    { "titel": "Lagebild", "text": "…" },
    { "titel": "Grundlagen", "begriffe": [ { "wort": "…", "text": "1–2 Sätze Erklärung für Lernende" } ] },
    { "titel": "Angriffsablauf", "schritte": [ "Stichwort: Erklärung …" ] },
    { "titel": "Betroffene Systeme", "text": "…" },
    { "titel": "Maßnahmen", "punkte": [ "eine Maßnahme pro Punkt" ] },
    { "titel": "Prüfungsrelevanz (CEH)", "text": "Modul(e) des CEH v13 + Begriffe + eine typische Prüfungsfrage" }
  ],
  "quellen": [ { "name": "SecurityWeek", "titel": "Originaltitel", "url": "https://…", "zeit": "ISO-Zeit der Veröffentlichung (oder nur JJJJ-MM-TT, wenn keine Uhrzeit bekannt)" } ]
}
```
- `fakten`: 2–4 Kacheln, passend zum Thema (bei Schwachstellen CVE/CVSS/Betrifft/Patch; bei Angriffen z. B. Gruppe/Ziel/Methode/Seit; bei Technik z. B. Was/Wer/Status/Bedeutung).
- Abschnitte an die Art anpassen: bei Technologie „Funktionsweise“ statt „Angriffsablauf“, bei Recht & Politik „Was sich ändert“. „Grundlagen“ (3–6 Begriffe) und „Prüfungsrelevanz (CEH)“ immer.
- Schritte im Ablauf beginnen mit einem Stichwort und Doppelpunkt („Aufklärung: …“).
- Quellen: 3–6, mit echter Veröffentlichungszeit aus der Seite.

### Belege und Einordnung (Pflicht)
- Jeder Absatz (`text`), jeder Schritt und jede Maßnahme bekommt Belege: `q` = Liste der Nummern in `quellen` (ab 0), die die Aussage stützen.
- Schritte und Maßnahmen dafür als Objekt schreiben: `{ "t": "Stichwort: Text", "q": [0, 2] }`. Bei Abschnitten mit `text` steht `q` direkt im Abschnitt.
- Was du selbst schlussfolgerst, verknüpfst oder einordnest und so nicht in den Quellen steht, bekommt zusätzlich `"e": true` (die App zeigt „Einordnung“). Die CEH-Einordnung hat immer `"e": true`. Reine Begriffserklärungen in „Grundlagen“ brauchen keine Belege.
- Lieber eine Aussage weglassen als sie ohne Beleg als Fakt darzustellen.

## Prüfschritt vor dem Veröffentlichen (Pflicht)
1. Jede Quelle noch einmal aufrufen (WebFetch).
2. Jede Zahl, CVE-Nummer, jeden CVSS-Wert, jedes Datum, jeden Produkt- und Gruppennamen im Text mit den in `q` genannten Quellen abgleichen.
3. Steht etwas nicht in den genannten Quellen: richtige Quelle ergänzen, als Einordnung (`"e": true`) markieren, wenn es eine Schlussfolgerung ist, oder streichen.
4. Veröffentlichungszeiten der Quellen gegen die Seiten prüfen.

## Rückfall ohne KI
Fehlt das Thema morgens, speichert die GitHub Action `schlagzeile.yml` (7:30 UTC) die meistberichtete RSS-Meldung (`"auto": true`, Art „Schlagzeile“).

## 3. Veröffentlichen
- Dieselbe Datei zusätzlich als `news/latest.json` speichern.
- In `news/index.json` das Datum vorne in `"tage"` ergänzen (höchstens 90 Einträge, ältere Dateien dürfen liegen bleiben).
- JSON prüfen (`python3 -m json.tool`), dann auf `main` committen und pushen (nur Dateien in `news/`).
