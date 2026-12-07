import { isISODate } from './dates';
import { createInitialData, DEFAULT_SETTINGS, DEFAULT_WEEK, SCHEMA_VERSION, type AppData } from './model';

export const STORAGE_KEY = 'umsatz-ziel:data';

/** Prüft und ergänzt geladene Daten (auch für JSON-Import). Wirft bei Unsinn. */
export function normalizeData(raw: unknown): AppData {
  if (!raw || typeof raw !== 'object') throw new Error('Keine gültigen Daten');
  const r = raw as Partial<AppData>;
  if (!Array.isArray(r.periods) || r.periods.length === 0) throw new Error('Keine Zeiträume gefunden');
  if (!Array.isArray(r.entries)) throw new Error('Keine Einträge gefunden');
  for (const p of r.periods) {
    if (!p.id || !isISODate(p.start) || !isISODate(p.end)) throw new Error('Ungültiger Zeitraum');
  }
  for (const e of r.entries) {
    if (!isISODate(e.date) || typeof e.amount !== 'number' || !Number.isFinite(e.amount)) {
      throw new Error('Ungültiger Eintrag');
    }
  }
  const people = Array.isArray(r.people) && r.people.length ? r.people : [{ id: 'me', name: 'Ich', role: 'owner' as const, active: true }];
  const settings = {
    ...DEFAULT_SETTINGS,
    ...(r.settings ?? {}),
    commission: { ...DEFAULT_SETTINGS.commission, ...(r.settings?.commission ?? {}) },
  };
  const plans = (Array.isArray(r.plans) ? r.plans : []).map((p) => ({
    ...p,
    weekPattern: Array.isArray(p.weekPattern) ? p.weekPattern : [...DEFAULT_WEEK],
    overrides: p.overrides ?? {},
  }));
  const activePeriodId = r.periods.some((p) => p.id === r.activePeriodId) ? r.activePeriodId! : r.periods[0].id;
  const activePersonId = people.some((p) => p.id === r.activePersonId) ? r.activePersonId! : people[0].id;
  return {
    version: SCHEMA_VERSION,
    settings,
    people,
    periods: r.periods,
    plans,
    entries: r.entries.map((e) => ({ ...e, personId: e.personId ?? people[0].id })),
    activePeriodId,
    activePersonId,
  };
}

export function loadData(storage: Storage = localStorage): AppData {
  try {
    const txt = storage.getItem(STORAGE_KEY);
    if (txt) return normalizeData(JSON.parse(txt));
  } catch (err) {
    console.error('Daten konnten nicht geladen werden', err);
    // Defekte Daten sichern, nicht überschreiben
    const broken = storage.getItem(STORAGE_KEY);
    if (broken) storage.setItem(`${STORAGE_KEY}:defekt:${Date.now()}`, broken);
  }
  return createInitialData();
}

export function saveData(data: AppData, storage: Storage = localStorage): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(data));
}
