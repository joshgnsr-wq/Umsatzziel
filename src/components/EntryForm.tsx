import { useEffect, useRef, useState } from 'react';
import { formatDE, weekdayShortDE, type ISODate } from '../lib/dates';
import { formatEUR, formatNumberDE, parseAmount } from '../lib/money';
import type { Dispatch } from './common';
import type { Entry } from '../lib/model';

export default function EntryForm(props: { entries: Entry[]; personId: string; today: ISODate; dispatch: Dispatch }) {
  const { entries, personId, today, dispatch } = props;
  const [date, setDate] = useState<ISODate>(today);
  const existing = entries.find((e) => e.personId === personId && e.date === date);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Datum folgt "heute", solange der Nutzer es nicht bewusst geändert hat
  const lastToday = useRef(today);
  useEffect(() => {
    if (date === lastToday.current) setDate(today);
    lastToday.current = today;
  }, [today]); // eslint-disable-line react-hooks/exhaustive-deps

  // Vorhandenen Wert zum Korrigieren vorbelegen
  useEffect(() => {
    setText(existing ? formatNumberDE(existing.amount).replace(/\./g, '') : '');
  }, [date, existing?.amount]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!msg) return;
    const t = window.setTimeout(() => setMsg(null), 2200);
    return () => window.clearTimeout(t);
  }, [msg]);

  const save = () => {
    if (!text.trim()) {
      setMsg({ kind: 'err', text: 'Betrag eingeben' });
      return;
    }
    const v = parseAmount(text);
    if (v === null || v < 0) {
      setMsg({ kind: 'err', text: 'Ungültiger Betrag' });
      return;
    }
    dispatch({ type: 'setEntry', personId, date, amount: v });
    setMsg({ kind: 'ok', text: `${formatEUR(v)} für ${weekdayShortDE(date)} ${formatDE(date)} gespeichert` });
    inputRef.current?.blur();
  };

  return (
    <form
      className="entry"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <label className="entry-date">
        <span className="sr-only">Datum</span>
        <input type="date" value={date} required onChange={(e) => e.target.value && setDate(e.target.value)} />
        <span className="entry-date-label" aria-hidden="true">
          {date === today ? 'Heute' : `${weekdayShortDE(date)} ${formatDE(date).slice(0, 6)}`}
        </span>
      </label>
      <div className="euro-input big">
        <input
          ref={inputRef}
          inputMode="decimal"
          enterKeyHint="done"
          autoComplete="off"
          placeholder={existing ? '' : 'Umsatz'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-label="Umsatz in Euro"
        />
        <span>€</span>
      </div>
      <button type="submit" className="btn primary save" aria-label="Speichern">
        {existing ? '✓' : '+'}
      </button>
      {msg && (
        <p className={`toast ${msg.kind}`} role="status">
          {msg.text}
        </p>
      )}
    </form>
  );
}
