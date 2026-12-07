import { eachDay, type ISODate } from './dates';

/**
 * Datenmodell
 * ===========
 * Bewusst flach und normalisiert, damit Phase 2 (Mitarbeiter, Team-Ansicht,
 * Wirtschaftlichkeit) ohne Umbau möglich ist:
 *
 *  - people   : Personen. Der Inhaber selbst ist die erste Person (id 'me').
 *  - periods  : Abrechnungszeiträume (gelten für alle Personen gleich).
 *  - plans    : Ziel + Arbeitstage je Person UND Zeitraum.
 *  - entries  : Tagesumsätze je Person und Datum (unabhängig vom Zeitraum,
 *               dadurch gehen beim Verschieben von Zeitraumgrenzen oder beim
 *               Ändern des Ziels keine Werte verloren).
 */

export const SCHEMA_VERSION = 1;
export const OWNER_ID = 'me';

export interface Person {
  id: string;
  name: string;
  role: 'owner' | 'employee';
  active: boolean;
  // ---- Phase 2 (vorbereitet, noch ohne UI) ----
  /** Eintrittsdatum – bestimmt Erstjahr/Folgejahre der Provision. */
  startDate?: ISODate;
  /** Monatliche Lohnkosten (Arbeitgeber-brutto) für Break-even-Rechnung. */
  monthlyCost?: number;
}

export interface Period {
  id: string;
  name: string;
  start: ISODate; // inklusive
  end: ISODate; // inklusive
}

/** Wochentage 0 (So) … 6 (Sa), die standardmäßig Arbeitstage sind. */
export type WeekPattern = number[];

export interface Plan {
  personId: string;
  periodId: string;
  /** Umsatzziel in Euro (vor Storno). */
  goal: number;
  /** Standard-Arbeitswoche, i. d. R. Mo–Fr. */
  weekPattern: WeekPattern;
  /** Abweichungen vom Wochenmuster: true = Arbeitstag, false = frei. */
  overrides: Record<ISODate, boolean>;
}

export interface Entry {
  personId: string;
  date: ISODate;
  /** Neu-Umsatz in Euro */
  amount: number;
  updatedAt?: string;
}

export type AverageMode = 'entries' | 'elapsed';
export type Theme = 'system' | 'dark' | 'light';

export interface CommissionSettings {
  /** Stornoquote 0..1 */
  cancellationRate: number;
  /** Provisionssatz Neu 0..1 (Erstjahr) */
  rateNew: number;
  /** Umsatzsteuer 0..1 */
  vat: number;
  // ---- Phase 2 ----
  /** Provisionssatz Folgejahre 0..1 */
  rateFollowUp: number;
  /** Mitnahme-Provision auf Mitarbeiter-Umsatz 0..1 (optional, quartalsweise) */
  rateOverride: number;
}

export interface Settings {
  theme: Theme;
  averageMode: AverageMode;
  commission: CommissionSettings;
}

export interface AppData {
  version: number;
  settings: Settings;
  people: Person[];
  periods: Period[];
  plans: Plan[];
  entries: Entry[];
  activePeriodId: string;
  activePersonId: string;
}

export const DEFAULT_WEEK: WeekPattern = [1, 2, 3, 4, 5];

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  averageMode: 'elapsed',
  commission: {
    cancellationRate: 0.15,
    rateNew: 0.75,
    vat: 0.19,
    rateFollowUp: 0.125,
    rateOverride: 0.5,
  },
};

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

/** Vorbelegung beim allerersten Start. */
export function createInitialData(): AppData {
  const period: Period = { id: 'p-2026-12', name: 'Dez 2026 / Jan 2027', start: '2026-12-07', end: '2027-01-15' };
  const overrides: Record<ISODate, boolean> = {
    '2026-12-12': true, // Samstag Arbeit
  };
  // frei vom 23.12.2026 bis einschließlich 03.01.2027
  for (const d of eachDay('2026-12-23', '2027-01-03')) overrides[d] = false;
  return {
    version: SCHEMA_VERSION,
    settings: structuredClone(DEFAULT_SETTINGS),
    people: [{ id: OWNER_ID, name: 'Ich', role: 'owner', active: true }],
    periods: [period],
    plans: [{ personId: OWNER_ID, periodId: period.id, goal: 8000, weekPattern: [...DEFAULT_WEEK], overrides }],
    entries: [],
    activePeriodId: period.id,
    activePersonId: OWNER_ID,
  };
}

export function findPlan(data: AppData, personId: string, periodId: string): Plan {
  return (
    data.plans.find((p) => p.personId === personId && p.periodId === periodId) ?? {
      personId,
      periodId,
      goal: 0,
      weekPattern: [...DEFAULT_WEEK],
      overrides: {},
    }
  );
}

