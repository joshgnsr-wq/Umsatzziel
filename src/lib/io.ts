import { formatDE, parseDateDE, weekdayShortDE, type ISODate } from './dates';
import { formatNumberDE, parseAmount } from './money';
import { findPlan, type AppData, type Entry } from './model';
import { isWorkday } from './calc';
import { normalizeData } from './storage';

export function exportJSON(data: AppData): string {
  return JSON.stringify(data, null, 2);
}

export function importJSON(text: string): AppData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Datei ist kein gültiges JSON');
  }
  return normalizeData(parsed);
}

function csvCell(v: string): string {
  return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

/**
 * CSV für Excel (deutsch): Semikolon als Trenner, Komma als Dezimalzeichen,
 * UTF-8 mit BOM, damit Umlaute korrekt erscheinen.
 */
export function exportCSV(data: AppData): string {
  const header = ['Datum', 'Wochentag', 'Person', 'Zeitraum', 'Arbeitstag', 'Umsatz'];
  const lines = [header.join(';')];
  const sorted = [...data.entries].sort((a, b) => a.date.localeCompare(b.date) || a.personId.localeCompare(b.personId));
  for (const e of sorted) {
    const person = data.people.find((p) => p.id === e.personId)?.name ?? e.personId;
    const period = data.periods.find((p) => e.date >= p.start && e.date <= p.end);
    const workday = period ? (isWorkday(findPlan(data, e.personId, period.id), e.date) ? 'ja' : 'nein') : '';
    lines.push(
      [formatDE(e.date), weekdayShortDE(e.date), person, period?.name ?? '', workday, formatNumberDE(e.amount).replace(/\./g, '')]
        .map(csvCell)
        .join(';'),
    );
  }
  return '\ufeff' + lines.join('\r\n') + '\r\n';
}

function splitCSVLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      out.push(cur);
      cur = '';
    } else cur += ch;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

export interface CSVImportResult {
  entries: Entry[];
  skipped: number;
}

/**
 * Liest Tageswerte aus CSV. Erkennt Spalten "Datum" und "Umsatz" (sonst:
 * erste Spalte Datum, letzte Spalte Betrag). Datum als TT.MM.JJJJ oder
 * JJJJ-MM-TT. Spalte "Person" wird – falls vorhanden – per Name zugeordnet.
 */
export function importCSV(text: string, data: AppData, defaultPersonId: string): CSVImportResult {
  const lines = text.replace(/^\ufeff/, '').split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return { entries: [], skipped: 0 };
  const sep = lines[0].includes(';') ? ';' : lines[0].includes('\t') ? '\t' : ',';
  const first = splitCSVLine(lines[0], sep).map((h) => h.toLowerCase());
  let dateCol = 0;
  let amountCol = -1;
  let personCol = -1;
  let start = 0;
  if (first.includes('datum')) {
    dateCol = first.indexOf('datum');
    amountCol = first.findIndex((h) => h.startsWith('umsatz') || h === 'betrag');
    personCol = first.indexOf('person');
    start = 1;
  }
  const byKey = new Map<string, Entry>();
  let skipped = 0;
  for (const line of lines.slice(start)) {
    const cells = splitCSVLine(line, sep);
    const date: ISODate | null = parseDateDE(cells[dateCol] ?? '');
    const amount = parseAmount(cells[amountCol >= 0 ? amountCol : cells.length - 1] ?? '');
    if (!date || amount === null) {
      skipped++;
      continue;
    }
    let personId = defaultPersonId;
    if (personCol >= 0) {
      const name = cells[personCol];
      personId = data.people.find((p) => p.name === name || p.id === name)?.id ?? defaultPersonId;
    }
    byKey.set(`${personId}|${date}`, { personId, date, amount });
  }
  return { entries: [...byKey.values()], skipped };
}

/** Führt importierte Einträge zusammen (gleiches Datum + Person wird überschrieben). */
export function mergeEntries(existing: Entry[], incoming: Entry[]): Entry[] {
  const m = new Map(existing.map((e) => [`${e.personId}|${e.date}`, e]));
  for (const e of incoming) m.set(`${e.personId}|${e.date}`, e);
  return [...m.values()];
}
