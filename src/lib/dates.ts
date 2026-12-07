/**
 * Datumslogik auf Basis reiner Kalendertage im Format YYYY-MM-DD.
 * Intern wird ausschließlich mit UTC-Mitternacht gerechnet, dadurch gibt es
 * keine Sommerzeit-/Zeitzonen-Effekte. "Heute" wird explizit in Europe/Berlin
 * bestimmt.
 */
export type ISODate = string; // 'YYYY-MM-DD'

export const TIME_ZONE = 'Europe/Berlin';
const DAY_MS = 86_400_000;

const berlinFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Heutiges Datum in Berlin (unabhängig von der Zeitzone des Geräts). */
export function todayBerlin(now: Date = new Date()): ISODate {
  return berlinFmt.format(now);
}

export function isISODate(s: unknown): s is ISODate {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  return toISO(fromISO(s)) === s;
}

export function fromISO(d: ISODate): Date {
  const [y, m, day] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, day));
}

export function toISO(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function addDays(d: ISODate, n: number): ISODate {
  return toISO(new Date(fromISO(d).getTime() + n * DAY_MS));
}

/** 0 = Sonntag … 6 = Samstag */
export function weekday(d: ISODate): number {
  return fromISO(d).getUTCDay();
}

/** Anzahl Tage von a bis b (b − a). */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((fromISO(b).getTime() - fromISO(a).getTime()) / DAY_MS);
}

/** Alle Tage von start bis end, beide inklusive. */
export function eachDay(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  if (start > end) return out;
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

export function inRange(d: ISODate, start: ISODate, end: ISODate): boolean {
  return d >= start && d <= end;
}

export function maxDate(a: ISODate, b: ISODate): ISODate {
  return a > b ? a : b;
}
export function minDate(a: ISODate, b: ISODate): ISODate {
  return a < b ? a : b;
}

/** 07.12.2026 */
export function formatDE(d: ISODate): string {
  const [y, m, day] = d.split('-');
  return `${day}.${m}.${y}`;
}
/** 07.12. */
export function formatShortDE(d: ISODate): string {
  const [, m, day] = d.split('-');
  return `${day}.${m}.`;
}

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export function weekdayShortDE(d: ISODate): string {
  return WD[weekday(d)];
}

const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export function monthNameDE(month1: number): string {
  return MONTHS[month1 - 1];
}

/** Parst 'DD.MM.YYYY' oder 'YYYY-MM-DD'. */
export function parseDateDE(s: string): ISODate | null {
  const t = s.trim();
  if (isISODate(t)) return t;
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{2}|\d{4})$/.exec(t);
  if (!m) return null;
  const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const iso = `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return isISODate(iso) ? iso : null;
}

/**
 * Vorschlag für den Standard-Abrechnungszeitraum (16. bis 15.), der nach
 * einem gegebenen Enddatum beginnt.
 */
export function nextStandardPeriod(afterEnd: ISODate): { start: ISODate; end: ISODate } {
  const start = addDays(afterEnd, 1);
  const [y, m, d] = start.split('-').map(Number);
  // Ende: 15. desselben Monats, wenn Start vor dem 16. liegt, sonst 15. des Folgemonats
  const endDate = d <= 15 ? new Date(Date.UTC(y, m - 1, 15)) : new Date(Date.UTC(y, m, 15));
  return { start, end: toISO(endDate) };
}

/** Standard-Zeitraum (16.–15.), in dem ein Datum liegt. */
export function standardPeriodContaining(d: ISODate): { start: ISODate; end: ISODate } {
  const [y, m, day] = d.split('-').map(Number);
  if (day >= 16) {
    return { start: toISO(new Date(Date.UTC(y, m - 1, 16))), end: toISO(new Date(Date.UTC(y, m, 15))) };
  }
  return { start: toISO(new Date(Date.UTC(y, m - 2, 16))), end: toISO(new Date(Date.UTC(y, m - 1, 15))) };
}
