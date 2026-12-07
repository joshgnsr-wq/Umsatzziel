import { addDays, eachDay, maxDate, minDate, weekday, type ISODate } from './dates';
import type { AverageMode, Entry, Period, Plan } from './model';

/** Ist dieser Tag laut Plan ein Arbeitstag? */
export function isWorkday(plan: Pick<Plan, 'weekPattern' | 'overrides'>, date: ISODate): boolean {
  const o = plan.overrides[date];
  if (o !== undefined) return o;
  return plan.weekPattern.includes(weekday(date));
}

/** Alle Arbeitstage eines Zeitraums. */
export function workdaysInPeriod(period: Pick<Period, 'start' | 'end'>, plan: Pick<Plan, 'weekPattern' | 'overrides'>): ISODate[] {
  return eachDay(period.start, period.end).filter((d) => isWorkday(plan, d));
}

/** Tageswerte einer Person im Zeitraum als Map Datum → Betrag. */
export function entriesInPeriod(entries: Entry[], personId: string, period: Pick<Period, 'start' | 'end'>): Map<ISODate, number> {
  const m = new Map<ISODate, number>();
  for (const e of entries) {
    if (e.personId === personId && e.date >= period.start && e.date <= period.end) m.set(e.date, e.amount);
  }
  return m;
}

export interface PeriodStats {
  sum: number;
  goal: number;
  /** Ziel − Summe (kann negativ sein, wenn übertroffen) */
  rest: number;
  /** 0..n (1 = 100 %) */
  progress: number;
  totalWorkdays: number;
  /** Arbeitstage, die als "vergangen" zählen (vor heute; heute nur, wenn eingetragen) */
  elapsedWorkdays: number;
  /** Arbeitstage ab heute bzw. ab morgen, wenn heute schon eingetragen ist */
  remainingWorkdays: number;
  /** Ab diesem Tag wird der Tagesbedarf gerechnet */
  remainingFrom: ISODate;
  /** Rest ÷ verbleibende Arbeitstage; null, wenn keine Arbeitstage mehr übrig */
  dailyNeed: number | null;
  /** Anzahl Tage mit Eintrag im Zeitraum */
  entryDays: number;
  todayHasEntry: boolean;
  /** Durchschnitt pro Arbeitstag nach gewähltem Modus; null, wenn noch keine Basis */
  average: number | null;
  /** Soll-Stand nach Plan bis jetzt */
  planToDate: number;
  /** Ist − Soll (positiv = vorne) */
  planDiff: number;
  /** Schnitt × alle Arbeitstage; null, wenn noch kein Schnitt */
  forecast: number | null;
  status: 'before' | 'running' | 'ended';
}

export interface StatsInput {
  period: Pick<Period, 'start' | 'end'>;
  plan: Pick<Plan, 'goal' | 'weekPattern' | 'overrides'>;
  amounts: Map<ISODate, number>;
  today: ISODate;
  averageMode: AverageMode;
}

export function computeStats({ period, plan, amounts, today, averageMode }: StatsInput): PeriodStats {
  const workdays = workdaysInPeriod(period, plan);
  const totalWorkdays = workdays.length;
  const goal = plan.goal;

  let sum = 0;
  for (const v of amounts.values()) sum += v;
  sum = Math.round(sum * 100) / 100;

  const todayHasEntry = amounts.has(today);
  const status: PeriodStats['status'] = today < period.start ? 'before' : today > period.end ? 'ended' : 'running';

  // Vergangene Arbeitstage: alle vor heute, heute nur mit Eintrag
  const elapsedWorkdays = workdays.filter((d) => d < today || (d === today && todayHasEntry)).length;

  // Verbleibende Arbeitstage: ab heute, oder ab morgen wenn heute eingetragen
  const from = maxDate(todayHasEntry ? addDays(today, 1) : today, period.start);
  const remainingWorkdays = workdays.filter((d) => d >= from).length;

  const rest = goal - sum;
  const dailyNeed = remainingWorkdays > 0 ? Math.max(rest, 0) / remainingWorkdays : null;

  const entryDays = amounts.size;
  const avgBase = averageMode === 'entries' ? entryDays : elapsedWorkdays;
  const average = avgBase > 0 ? sum / avgBase : null;

  const planToDate = totalWorkdays > 0 ? (goal / totalWorkdays) * elapsedWorkdays : 0;
  const planDiff = sum - planToDate;
  const forecast = average === null ? null : average * totalWorkdays;

  return {
    sum,
    goal,
    rest,
    progress: goal > 0 ? sum / goal : 0,
    totalWorkdays,
    elapsedWorkdays,
    remainingWorkdays,
    remainingFrom: minDate(from, addDays(period.end, 1)),
    dailyNeed,
    entryDays,
    todayHasEntry,
    average,
    planToDate,
    planDiff,
    forecast,
    status,
  };
}

export interface ChartPoint {
  date: ISODate;
  workday: boolean;
  /** Tagesumsatz (null = kein Eintrag) */
  amount: number | null;
  /** kumulierter Ist-Wert; null für Tage nach heute */
  cumActual: number | null;
  /** kumulierter Soll-Wert laut Plan */
  cumPlan: number;
}

/** Datenreihen für den Verlauf: Ist kumuliert, Soll-Linie, Balken je Tag. */
export function chartSeries(input: Omit<StatsInput, 'averageMode'>): ChartPoint[] {
  const { period, plan, amounts, today } = input;
  const days = eachDay(period.start, period.end);
  const total = days.filter((d) => isWorkday(plan, d)).length;
  const perDay = total > 0 ? plan.goal / total : 0;
  let cumA = 0;
  let wd = 0;
  // Ist-Linie bis heute bzw. bis zum letzten Eintrag (falls nachgetragen)
  let lastEntry = '';
  for (const d of amounts.keys()) if (d > lastEntry) lastEntry = d;
  const actualUntil = maxDate(today, lastEntry || today);
  return days.map((d) => {
    const workday = isWorkday(plan, d);
    if (workday) wd++;
    const amount = amounts.get(d) ?? null;
    cumA += amount ?? 0;
    return {
      date: d,
      workday,
      amount,
      cumActual: d <= actualUntil ? Math.round(cumA * 100) / 100 : null,
      cumPlan: perDay * wd,
    };
  });
}
