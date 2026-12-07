import { describe, expect, it } from 'vitest';
import { chartSeries, computeStats, entriesInPeriod, isWorkday, workdaysInPeriod } from './calc';
import { eachDay } from './dates';
import { createInitialData, DEFAULT_WEEK, OWNER_ID, type AppData, type Plan } from './model';
import { reducer } from './actions';

const FIRST = { start: '2026-12-07', end: '2027-01-15' };

function firstPlan(): Plan {
  return createInitialData().plans[0];
}

function amounts(list: Record<string, number>) {
  return new Map(Object.entries(list));
}

/** gleicher Betrag für jeden Arbeitstag im Bereich */
function fill(plan: Plan, from: string, to: string, value: number): Record<string, number> {
  const out: Record<string, number> = {};
  for (const d of eachDay(from, to)) if (isWorkday(plan, d)) out[d] = value;
  return out;
}

describe('Arbeitstage', () => {
  it('Standard Mo–Fr, Sa/So frei', () => {
    const plan = { weekPattern: DEFAULT_WEEK, overrides: {} };
    expect(isWorkday(plan, '2026-12-07')).toBe(true); // Mo
    expect(isWorkday(plan, '2026-12-12')).toBe(false); // Sa
    expect(isWorkday(plan, '2026-12-13')).toBe(false); // So
  });

  it('Vorbelegung 07.12.2026–15.01.2027: 23 Arbeitstage', () => {
    const plan = firstPlan();
    const days = workdaysInPeriod(FIRST, plan);
    expect(days).toHaveLength(23);
    expect(days[0]).toBe('2026-12-07');
    expect(days).toContain('2026-12-12'); // Samstag gearbeitet
    expect(days).not.toContain('2026-12-19'); // folgender Samstag frei
    expect(days).toContain('2026-12-22');
    expect(days).not.toContain('2026-12-23'); // Urlaub beginnt
    expect(days).not.toContain('2027-01-01');
    expect(days).toContain('2027-01-04'); // erster Tag nach Urlaub
    expect(days[days.length - 1]).toBe('2027-01-15'); // Enddatum inklusive
  });

  it('Zeitraumgrenzen: Einträge außerhalb zählen nicht', () => {
    const m = entriesInPeriod(
      [
        { personId: OWNER_ID, date: '2026-12-06', amount: 100 },
        { personId: OWNER_ID, date: '2026-12-07', amount: 200 },
        { personId: OWNER_ID, date: '2027-01-15', amount: 300 },
        { personId: OWNER_ID, date: '2027-01-16', amount: 400 },
        { personId: 'other', date: '2026-12-08', amount: 999 },
      ],
      OWNER_ID,
      FIRST,
    );
    expect([...m.values()]).toEqual([200, 300]);
  });

  it('Zeitraum über Zeitumstellung zählt jeden Tag genau einmal', () => {
    expect(eachDay('2027-03-16', '2027-04-15')).toHaveLength(31);
    expect(eachDay('2026-10-16', '2026-11-15')).toHaveLength(31);
  });
});

describe('Tagesbedarf', () => {
  it('mit Samstag als Arbeitstag, Samstag noch nicht eingetragen', () => {
    const plan = firstPlan();
    const s = computeStats({
      period: FIRST,
      plan,
      amounts: amounts(fill(plan, '2026-12-07', '2026-12-11', 400)),
      today: '2026-12-12',
      averageMode: 'elapsed',
    });
    expect(s.sum).toBe(2000);
    expect(s.rest).toBe(6000);
    expect(s.elapsedWorkdays).toBe(5);
    expect(s.remainingWorkdays).toBe(18); // Samstag zählt mit
    expect(s.dailyNeed).toBeCloseTo(6000 / 18, 6);
  });

  it('mit Samstag als Arbeitstag, Samstag bereits eingetragen → ab morgen', () => {
    const plan = firstPlan();
    const s = computeStats({
      period: FIRST,
      plan,
      amounts: amounts({ ...fill(plan, '2026-12-07', '2026-12-11', 400), '2026-12-12': 300 }),
      today: '2026-12-12',
      averageMode: 'elapsed',
    });
    expect(s.sum).toBe(2300);
    expect(s.remainingFrom).toBe('2026-12-13');
    expect(s.remainingWorkdays).toBe(17);
    expect(s.elapsedWorkdays).toBe(6);
    expect(s.dailyNeed).toBeCloseTo(5700 / 17, 6);
  });

  it('ohne Samstag-Override ist der Samstag frei', () => {
    const plan = { ...firstPlan(), overrides: {} };
    const s = computeStats({ period: FIRST, plan, amounts: new Map(), today: '2026-12-12', averageMode: 'elapsed' });
    // ohne Urlaub: 14.12.–15.01. = 25 Werktage
    expect(s.remainingWorkdays).toBe(25);
  });

  it('am ersten Tag: Ziel ÷ alle Arbeitstage', () => {
    const plan = firstPlan();
    const s = computeStats({ period: FIRST, plan, amounts: new Map(), today: '2026-12-07', averageMode: 'elapsed' });
    expect(s.dailyNeed).toBeCloseTo(8000 / 23, 6);
  });

  it('vor Zeitraumbeginn wird ab Start gerechnet', () => {
    const plan = firstPlan();
    const s = computeStats({ period: FIRST, plan, amounts: new Map(), today: '2026-12-01', averageMode: 'elapsed' });
    expect(s.status).toBe('before');
    expect(s.remainingWorkdays).toBe(23);
    expect(s.elapsedWorkdays).toBe(0);
  });

  it('am letzten Tag mit Eintrag: kein Tagesbedarf mehr', () => {
    const plan = firstPlan();
    const s = computeStats({
      period: FIRST,
      plan,
      amounts: amounts(fill(plan, '2026-12-07', '2027-01-15', 300)),
      today: '2027-01-15',
      averageMode: 'elapsed',
    });
    expect(s.remainingWorkdays).toBe(0);
    expect(s.dailyNeed).toBeNull();
    expect(s.elapsedWorkdays).toBe(23);
  });

  it('Ziel übertroffen: Tagesbedarf 0', () => {
    const plan = firstPlan();
    const s = computeStats({ period: FIRST, plan, amounts: amounts({ '2026-12-07': 9000 }), today: '2026-12-08', averageMode: 'elapsed' });
    expect(s.rest).toBe(-1000);
    expect(s.dailyNeed).toBe(0);
  });
});

describe('Zeitraum 07.12.–15.01. mit freien Tagen', () => {
  // Heute im Urlaub (28.12.), alle 13 Arbeitstage vor dem Urlaub mit je 300 €
  const plan = firstPlan();
  const input = {
    period: FIRST,
    plan,
    amounts: amounts(fill(plan, '2026-12-07', '2026-12-22', 300)),
    today: '2026-12-28',
  };

  it('zählt freie Tage nicht als Arbeitstage', () => {
    const s = computeStats({ ...input, averageMode: 'elapsed' });
    expect(s.sum).toBe(3900);
    expect(s.elapsedWorkdays).toBe(13);
    expect(s.remainingWorkdays).toBe(10);
    expect(s.dailyNeed).toBeCloseTo(410, 6);
  });

  it('Soll-Ist', () => {
    const s = computeStats({ ...input, averageMode: 'elapsed' });
    expect(s.planToDate).toBeCloseTo((8000 / 23) * 13, 6); // 4.521,74
    expect(s.planDiff).toBeCloseTo(3900 - (8000 / 23) * 13, 6); // −621,74 → hinten
    expect(s.planDiff).toBeLessThan(0);
  });

  it('Soll-Ist positiv, wenn vorne', () => {
    const s = computeStats({ ...input, amounts: amounts(fill(plan, '2026-12-07', '2026-12-22', 400)), averageMode: 'elapsed' });
    expect(s.planDiff).toBeCloseTo(5200 - (8000 / 23) * 13, 6);
    expect(s.planDiff).toBeGreaterThan(0);
  });

  it('Prognose = Schnitt × alle Arbeitstage', () => {
    const s = computeStats({ ...input, averageMode: 'elapsed' });
    expect(s.average).toBe(300);
    expect(s.forecast).toBe(300 * 23);
  });

  it('Schnitt-Modus: nur Tage mit Eintrag vs. vergangene Arbeitstage', () => {
    // 10 von 13 Arbeitstagen eingetragen, je 390 €
    const days = workdaysInPeriod(FIRST, plan).slice(0, 10);
    const a = amounts(Object.fromEntries(days.map((d) => [d, 390])));
    const byEntries = computeStats({ ...input, amounts: a, averageMode: 'entries' });
    const byElapsed = computeStats({ ...input, amounts: a, averageMode: 'elapsed' });
    expect(byEntries.average).toBe(390);
    expect(byEntries.forecast).toBe(390 * 23);
    expect(byElapsed.average).toBe(300);
    expect(byElapsed.forecast).toBe(300 * 23);
  });

  it('ohne Daten keine Prognose', () => {
    const s = computeStats({ period: FIRST, plan, amounts: new Map(), today: '2026-12-07', averageMode: 'elapsed' });
    expect(s.average).toBeNull();
    expect(s.forecast).toBeNull();
    expect(s.planDiff).toBe(0);
  });
});

describe('Ziel ändern mitten im Zeitraum', () => {
  it('Einträge und Arbeitstage bleiben erhalten, Kennzahlen passen sich an', () => {
    let data: AppData = createInitialData();
    const plan = data.plans[0];
    for (const [date, amount] of Object.entries(fill(plan, '2026-12-07', '2026-12-11', 500))) {
      data = reducer(data, { type: 'setEntry', personId: OWNER_ID, date, amount });
    }
    const before = data.entries.length;
    data = reducer(data, { type: 'setGoal', periodId: data.activePeriodId, personId: OWNER_ID, goal: 10000 });
    expect(data.entries).toHaveLength(before);
    expect(data.plans[0].overrides['2026-12-12']).toBe(true);

    const p = data.plans.find((x) => x.periodId === data.activePeriodId)!;
    const s = computeStats({
      period: FIRST,
      plan: p,
      amounts: entriesInPeriod(data.entries, OWNER_ID, FIRST),
      today: '2026-12-14',
      averageMode: 'elapsed',
    });
    expect(s.goal).toBe(10000);
    expect(s.sum).toBe(2500);
    expect(s.elapsedWorkdays).toBe(6); // inkl. Samstag ohne Eintrag
    expect(s.remainingWorkdays).toBe(17);
    expect(s.dailyNeed).toBeCloseTo(7500 / 17, 6);
    expect(s.planToDate).toBeCloseTo((10000 / 23) * 6, 6);
  });
});

describe('Verlauf', () => {
  it('Soll-Linie endet beim Ziel, Ist nur bis heute', () => {
    const plan = firstPlan();
    const series = chartSeries({ period: FIRST, plan, amounts: amounts({ '2026-12-07': 100, '2026-12-08': 200 }), today: '2026-12-08' });
    expect(series).toHaveLength(40);
    expect(series[series.length - 1].cumPlan).toBeCloseTo(8000, 6);
    expect(series[1].cumActual).toBe(300);
    expect(series[2].cumActual).toBeNull();
  });
});
