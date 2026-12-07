# Umsatz-Ziel

Kleine PWA (mobil zuerst, deutsch): täglich den Neu-Umsatz eintragen und sofort sehen,
wo du zum Ziel stehst und was du pro Arbeitstag noch brauchst.
Alle Daten bleiben lokal im Browser (localStorage), kein Login, offline lauffähig.

## Starten

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install
npm run dev        # Entwicklungsserver: http://localhost:5173
```

Im gleichen WLAN aufs Handy: `npm run dev -- --host` und die angezeigte Netzwerk-Adresse
öffnen. Der Offline-Modus (Service Worker) ist nur im Build aktiv.

## Tests und Build

```bash
npm test           # Vitest: Rechenlogik, Datum, Import/Export
npm run build      # Typprüfung + Produktions-Build nach dist/
npm run preview    # Build lokal ansehen: http://localhost:4173
```

## Deployment (kostenlos)

**GitHub Pages** (Workflow liegt bei: `.github/workflows/deploy.yml`)

1. Neues Repository auf GitHub anlegen und den Code auf `main` pushen.
2. Im Repository: *Settings → Pages → Source: GitHub Actions*.
3. Jeder Push auf `main` testet, baut und veröffentlicht unter
   `https://<benutzer>.github.io/<repo>/`. Die App verwendet relative Pfade, dadurch ist keine Anpassung nötig.

**Netlify**: Repository verbinden. `netlify.toml` setzt Build-Befehl und Ordner (`dist`).
Alternativ `npm run build` ausführen und den Ordner `dist` per Drag-and-drop auf app.netlify.com/drop ziehen.

**Aufs iPhone**: Die URL in Safari öffnen → Teilen → „Zum Home-Bildschirm“.
Danach startet die App im Vollbild und funktioniert auch offline.

> Wichtig: Die Daten liegen nur in diesem Browser auf diesem Gerät. Unter *Einstellungen → Daten sichern*
> regelmäßig ein JSON-Backup exportieren. Die CSV-Datei (Semikolon, Dezimalkomma) öffnet sich direkt in Excel.
> Unter iOS kann Safari Daten von Websites löschen, die lange nicht genutzt wurden. Für installierte Home-Bildschirm-Apps gilt das nicht.

## Bedienung

- **Heute**: Betrag eintippen, Enter. Das Datum ist standardmäßig heute und kann per Tipp auf „Heute“ geändert werden.
  Ein vorhandener Wert wird zum Korrigieren vorbelegt. Tipp auf „Ziel ✎“ ändert das Ziel.
- **Kalender**: Tage als Arbeitstag/frei umschalten oder Umsätze nachtragen und korrigieren.
- **Zeiträume**: aktiven Zeitraum bearbeiten (Name, Start, Ende, Ziel), neuen anlegen
  (Vorschlag: 16. bis 15.), zwischen Zeiträumen wechseln, Archiv.
- **Einstellungen**: Theme, Schnitt-Modus, Storno/Provision/USt., Export/Import.

## Rechenregeln

Alle Formeln stehen in `src/lib/calc.ts` und `src/lib/commission.ts` und sind getestet.

| Kennzahl | Formel |
|---|---|
| Rest | Ziel − Summe |
| Vergangene Arbeitstage | Arbeitstage vor heute; heute nur, wenn schon eingetragen |
| Tagesbedarf | Rest ÷ Arbeitstage ab heute (ab morgen, wenn heute eingetragen) |
| Schnitt | Summe ÷ vergangene Arbeitstage **oder** ÷ Tage mit Eintrag (Einstellung) |
| Soll-Ist | Summe − Ziel ÷ alle Arbeitstage × vergangene Arbeitstage |
| Prognose | Schnitt × alle Arbeitstage |
| Provision netto | Umsatz × (1 − Storno) × Provisionssatz |
| Provision brutto | netto × (1 + USt.) |

Datumslogik: Alle Tage sind reine Kalenderdaten (`YYYY-MM-DD`), gerechnet wird in UTC-Tagen.
„Heute“ wird immer in Europe/Berlin bestimmt. Start und Ende eines Zeitraums sind inklusive.

## Projektstruktur

```
src/
  lib/            reine Logik, ohne React
    dates.ts        Datum (Berlin, ohne Zeitzonenfehler), Standardzeitraum 16.–15.
    money.ts        Format 1.234,56 € und Parsing von Eingaben
    model.ts        Datenmodell + Vorbelegung
    calc.ts         Kennzahlen + Diagrammreihen
    commission.ts   Provision, Break-even (Phase 2)
    actions.ts      Reducer: alle Änderungen an den Daten
    storage.ts      Laden/Speichern/Validieren
    io.ts           JSON-/CSV-Export und -Import
    *.test.ts       Vitest
  components/     Dashboard, Eingabe, Diagramm (eigenes SVG), Kalender, Zeiträume, Einstellungen
  sw-template.js  Service Worker (wird beim Build mit Asset-Liste erzeugt)
public/           Manifest, Icons
```

## Datenmodell (vorbereitet für Phase 2)

```ts
AppData {
  people:  Person[]   // du bist { id: 'me', role: 'owner' }; Mitarbeiter: role 'employee', monthlyCost, startDate
  periods: Period[]   // { id, name, start, end }: gemeinsam für alle Personen
  plans:   Plan[]     // { personId, periodId, goal, weekPattern, overrides }: Ziel + Arbeitstage je Person UND Zeitraum
  entries: Entry[]    // { personId, date, amount }: unabhängig vom Zeitraum
  settings            // theme, averageMode, commission { cancellationRate, rateNew, vat, rateFollowUp, rateOverride }
}
```

- Einträge hängen am **Datum**, nicht am Zeitraum. Wenn du Grenzen verschiebst oder das Ziel änderst, geht nichts verloren.
- Arbeitstage werden als **Abweichungen** vom Wochenmuster (Mo–Fr) gespeichert.
- Phase 2 braucht dadurch keinen Umbau:
  - **Mitarbeiter**: weitere `people` mit eigenen `plans` und `entries`. Alle Rechenfunktionen arbeiten bereits pro `personId`.
  - **Team-Ansicht**: `computeStats` je Person, danach summieren oder ranken. Die Ampel kommt aus `planDiff`.
  - **Wirtschaftlichkeit**: `breakEvenRevenue(monthlyCost, settings.commission, folgejahre)` ist schon vorhanden und getestet
    (Erstjahr 75 %, Folgejahre je 12,5 %).
  - **Mitnahme-Provision**: Der Satz `rateOverride` (50 %) liegt in den Einstellungen, die quartalsweise Auswertung kommt aus `entries`.
