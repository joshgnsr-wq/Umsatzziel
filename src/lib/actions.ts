import { isWorkday } from './calc';
import { isISODate, weekday, type ISODate } from './dates';
import { round2 } from './money';
import { DEFAULT_WEEK, findPlan, newId, type AppData, type Plan, type Settings, type Entry } from './model';
import { mergeEntries } from './io';

export type Action =
  | { type: 'setEntry'; personId: string; date: ISODate; amount: number | null }
  | { type: 'setGoal'; periodId: string; personId: string; goal: number }
  | { type: 'toggleWorkday'; periodId: string; personId: string; date: ISODate }
  | { type: 'addPeriod'; name: string; start: ISODate; end: ISODate; goal: number; id?: string }
  | { type: 'updatePeriod'; id: string; name: string; start: ISODate; end: ISODate }
  | { type: 'deletePeriod'; id: string }
  | { type: 'setActivePeriod'; id: string }
  | { type: 'setSettings'; settings: Partial<Settings> }
  | { type: 'importEntries'; entries: Entry[] }
  | { type: 'replaceAll'; data: AppData };

function upsertPlan(data: AppData, plan: Plan): Plan[] {
  const others = data.plans.filter((p) => !(p.personId === plan.personId && p.periodId === plan.periodId));
  return [...others, plan];
}

export function reducer(data: AppData, action: Action): AppData {
  switch (action.type) {
    case 'setEntry': {
      const entries = data.entries.filter((e) => !(e.personId === action.personId && e.date === action.date));
      if (action.amount !== null) {
        entries.push({ personId: action.personId, date: action.date, amount: round2(action.amount), updatedAt: new Date().toISOString() });
      }
      return { ...data, entries };
    }
    case 'setGoal': {
      // Nur das Ziel ändert sich – Einträge und Arbeitstage bleiben unberührt.
      const plan = findPlan(data, action.personId, action.periodId);
      return { ...data, plans: upsertPlan(data, { ...plan, goal: Math.max(0, round2(action.goal)) }) };
    }
    case 'toggleWorkday': {
      const plan = findPlan(data, action.personId, action.periodId);
      const next = !isWorkday(plan, action.date);
      const overrides = { ...plan.overrides };
      const byPattern = plan.weekPattern.includes(weekday(action.date));
      if (next === byPattern) delete overrides[action.date];
      else overrides[action.date] = next;
      return { ...data, plans: upsertPlan(data, { ...plan, overrides }) };
    }
    case 'addPeriod': {
      if (!isISODate(action.start) || !isISODate(action.end) || action.start > action.end) return data;
      const id = action.id ?? newId();
      const plans = data.people.map<Plan>((p) => ({
        personId: p.id,
        periodId: id,
        goal: p.id === data.activePersonId ? action.goal : 0,
        weekPattern: [...DEFAULT_WEEK],
        overrides: {},
      }));
      return {
        ...data,
        periods: [...data.periods, { id, name: action.name, start: action.start, end: action.end }],
        plans: [...data.plans, ...plans],
        activePeriodId: id,
      };
    }
    case 'updatePeriod': {
      if (!isISODate(action.start) || !isISODate(action.end) || action.start > action.end) return data;
      return {
        ...data,
        periods: data.periods.map((p) => (p.id === action.id ? { ...p, name: action.name, start: action.start, end: action.end } : p)),
      };
    }
    case 'deletePeriod': {
      if (data.periods.length <= 1) return data;
      const periods = data.periods.filter((p) => p.id !== action.id);
      return {
        ...data,
        periods,
        plans: data.plans.filter((p) => p.periodId !== action.id),
        activePeriodId: data.activePeriodId === action.id ? periods[periods.length - 1].id : data.activePeriodId,
      };
    }
    case 'setActivePeriod':
      return data.periods.some((p) => p.id === action.id) ? { ...data, activePeriodId: action.id } : data;
    case 'setSettings':
      return {
        ...data,
        settings: {
          ...data.settings,
          ...action.settings,
          commission: { ...data.settings.commission, ...(action.settings.commission ?? {}) },
        },
      };
    case 'importEntries':
      return { ...data, entries: mergeEntries(data.entries, action.entries) };
    case 'replaceAll':
      return action.data;
  }
}
