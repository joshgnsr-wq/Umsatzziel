import { describe, expect, it } from 'vitest';
import { breakEvenRevenue, computeCommission } from './commission';
import { formatEUR, formatEURSigned, parseAmount } from './money';
import { nextStandardPeriod, parseDateDE, standardPeriodContaining, todayBerlin } from './dates';
import { createInitialData, DEFAULT_SETTINGS, OWNER_ID } from './model';
import { exportCSV, exportJSON, importCSV, importJSON } from './io';
import { reducer } from './actions';

describe('Provision', () => {
  it('Beispiel: 8.000 € → 6.800 € → 5.100 € netto → 6.069 € brutto', () => {
    const r = computeCommission(8000, DEFAULT_SETTINGS.commission);
    expect(r.afterCancellation).toBeCloseTo(6800, 6);
    expect(r.net).toBeCloseTo(5100, 6);
    expect(r.gross).toBeCloseTo(6069, 6);
  });

  it('Break-even (Phase 2): 3.000 € Lohnkosten', () => {
    expect(breakEvenRevenue(3000, DEFAULT_SETTINGS.commission)).toBeCloseTo(3000 / (0.85 * 0.75), 6);
    expect(breakEvenRevenue(3000, DEFAULT_SETTINGS.commission, 2)).toBeCloseTo(3000 / (0.85 * 1.0), 6);
  });
});

describe('Geldformat', () => {
  it('formatiert deutsch', () => {
    expect(formatEUR(1234.56).replace(/\u00a0/g, ' ')).toBe('1.234,56 €');
    expect(formatEUR(0).replace(/\u00a0/g, ' ')).toBe('0,00 €');
    expect(formatEURSigned(-621.739).replace(/\u00a0/g, ' ')).toBe('−621,74 €');
    expect(formatEURSigned(12).replace(/\u00a0/g, ' ')).toBe('+12,00 €');
  });

  it.each([
    ['1234', 1234],
    ['1234,5', 1234.5],
    ['1.234,56', 1234.56],
    ['1234.56', 1234.56],
    ['1.234', 1234],
    ['1 234,56 €', 1234.56],
    ['0', 0],
    [',5', null],
    ['abc', null],
    ['', null],
    ['12,3,4', null],
  ])('parseAmount(%s) = %s', (input, expected) => {
    expect(parseAmount(input)).toBe(expected);
  });
});

describe('Datum', () => {
  it('heute in Berlin, auch um Mitternacht', () => {
    expect(todayBerlin(new Date('2026-12-07T22:59:59Z'))).toBe('2026-12-07');
    expect(todayBerlin(new Date('2026-12-07T23:00:00Z'))).toBe('2026-12-08'); // 00:00 MEZ
    expect(todayBerlin(new Date('2027-07-15T21:59:00Z'))).toBe('2027-07-15'); // 23:59 MESZ
    expect(todayBerlin(new Date('2027-07-15T22:00:00Z'))).toBe('2027-07-16');
  });

  it('nächster Standard-Zeitraum 16.–15.', () => {
    expect(nextStandardPeriod('2027-01-15')).toEqual({ start: '2027-01-16', end: '2027-02-15' });
    expect(nextStandardPeriod('2027-12-15')).toEqual({ start: '2027-12-16', end: '2028-01-15' });
    expect(nextStandardPeriod('2027-02-05')).toEqual({ start: '2027-02-06', end: '2027-02-15' });
    expect(standardPeriodContaining('2027-01-10')).toEqual({ start: '2026-12-16', end: '2027-01-15' });
    expect(standardPeriodContaining('2027-01-16')).toEqual({ start: '2027-01-16', end: '2027-02-15' });
  });

  it('parst deutsche Daten', () => {
    expect(parseDateDE('07.12.2026')).toBe('2026-12-07');
    expect(parseDateDE('7.1.27')).toBe('2027-01-07');
    expect(parseDateDE('31.02.2027')).toBeNull();
  });
});

describe('Export/Import', () => {
  it('JSON hin und zurück', () => {
    let d = createInitialData();
    d = reducer(d, { type: 'setEntry', personId: OWNER_ID, date: '2026-12-07', amount: 432.1 });
    expect(importJSON(exportJSON(d))).toEqual(d);
  });

  it('JSON-Import lehnt Unsinn ab', () => {
    expect(() => importJSON('{"foo":1}')).toThrow();
    expect(() => importJSON('kein json')).toThrow();
  });

  it('CSV hin und zurück', () => {
    let d = createInitialData();
    d = reducer(d, { type: 'setEntry', personId: OWNER_ID, date: '2026-12-07', amount: 1234.5 });
    d = reducer(d, { type: 'setEntry', personId: OWNER_ID, date: '2026-12-12', amount: 300 });
    const csv = exportCSV(d);
    expect(csv).toContain('07.12.2026;Mo;Ich;Dez 2026 / Jan 2027;ja;1234,50');
    expect(csv).toContain('12.12.2026;Sa;Ich;Dez 2026 / Jan 2027;ja;300,00');
    const r = importCSV(csv, d, OWNER_ID);
    expect(r.skipped).toBe(0);
    expect(r.entries.map((e) => [e.date, e.amount])).toEqual([
      ['2026-12-07', 1234.5],
      ['2026-12-12', 300],
    ]);
  });

  it('CSV ohne Kopfzeile', () => {
    const r = importCSV('08.12.2026;250,00\n09.12.2026;1.000,00\nquatsch;1', createInitialData(), OWNER_ID);
    expect(r.entries).toHaveLength(2);
    expect(r.entries[1].amount).toBe(1000);
    expect(r.skipped).toBe(1);
  });
});

describe('Reducer', () => {
  it('Arbeitstag umschalten und zurück entfernt den Override', () => {
    let d = createInitialData();
    const pid = d.activePeriodId;
    d = reducer(d, { type: 'toggleWorkday', periodId: pid, personId: OWNER_ID, date: '2026-12-19' });
    expect(d.plans[0].overrides['2026-12-19']).toBe(true);
    d = reducer(d, { type: 'toggleWorkday', periodId: pid, personId: OWNER_ID, date: '2026-12-19' });
    expect('2026-12-19' in d.plans[0].overrides).toBe(false);
  });

  it('Eintrag korrigieren ersetzt, null löscht', () => {
    let d = createInitialData();
    d = reducer(d, { type: 'setEntry', personId: OWNER_ID, date: '2026-12-07', amount: 100 });
    d = reducer(d, { type: 'setEntry', personId: OWNER_ID, date: '2026-12-07', amount: 150 });
    expect(d.entries).toHaveLength(1);
    expect(d.entries[0].amount).toBe(150);
    d = reducer(d, { type: 'setEntry', personId: OWNER_ID, date: '2026-12-07', amount: null });
    expect(d.entries).toHaveLength(0);
  });

  it('neuer Zeitraum wird aktiv, alter bleibt erhalten', () => {
    let d = createInitialData();
    d = reducer(d, { type: 'addPeriod', id: 'p2', name: 'Jan/Feb 2027', start: '2027-01-16', end: '2027-02-15', goal: 7000 });
    expect(d.periods).toHaveLength(2);
    expect(d.activePeriodId).toBe('p2');
    expect(d.plans.find((p) => p.periodId === 'p2')?.goal).toBe(7000);
  });
});
