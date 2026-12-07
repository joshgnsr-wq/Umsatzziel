import { useEffect, useReducer, useState } from 'react';
import { reducer } from './lib/actions';
import { todayBerlin } from './lib/dates';
import { loadData, saveData } from './lib/storage';

export function useAppData() {
  const [data, dispatch] = useReducer(reducer, undefined, () => loadData());
  useEffect(() => {
    saveData(data);
  }, [data]);
  return [data, dispatch] as const;
}

/** Heute in Berlin – aktualisiert sich beim Zurückkehren in die App und um Mitternacht. */
export function useToday(): string {
  const [today, setToday] = useState(() => todayBerlin());
  useEffect(() => {
    const update = () => setToday(todayBerlin());
    const id = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    window.addEventListener('focus', update);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', update);
      window.removeEventListener('focus', update);
    };
  }, []);
  return today;
}
