import { useEffect, useState } from 'react';
import { computeStats, entriesInPeriod } from '../lib/calc';
import { formatDE, nextStandardPeriod, monthNameDE, type ISODate } from '../lib/dates';
import { formatEUR, formatNumberDE, formatPercent, parseAmount } from '../lib/money';
import { findPlan, type Period } from '../lib/model';
import { activeContext, type ViewProps } from './common';

function suggestName(start: ISODate, end: ISODate): string {
  const a = monthNameDE(Number(start.slice(5, 7))).slice(0, 3);
  const b = monthNameDE(Number(end.slice(5, 7))).slice(0, 3);
  return a === b ? `${a} ${start.slice(0, 4)}` : `${a}/${b} ${end.slice(0, 4)}`;
}

interface FormState {
  name: string;
  start: string;
  end: string;
  goal: string;
}

function PeriodForm(props: { initial: FormState; submitLabel: string; onSubmit: (f: { name: string; start: ISODate; end: ISODate; goal: number }) => void; onCancel?: () => void }) {
  const [f, setF] = useState(props.initial);
  const [error, setError] = useState('');
  useEffect(() => setF(props.initial), [props.initial]);
  const set = (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setF({ ...f, [k]: e.target.value });
    setError('');
  };
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        const goal = parseAmount(f.goal);
        if (!f.start || !f.end || f.start > f.end) return setError('Ende muss nach dem Start liegen.');
        if (goal === null || goal < 0) return setError('Bitte ein gültiges Ziel eingeben.');
        props.onSubmit({ name: f.name.trim() || suggestName(f.start, f.end), start: f.start, end: f.end, goal });
      }}
    >
      <label>
        Name
        <input value={f.name} onChange={set('name')} placeholder={f.start && f.end ? suggestName(f.start, f.end) : ''} />
      </label>
      <div className="row gap">
        <label className="grow">
          Start
          <input type="date" value={f.start} onChange={set('start')} required />
        </label>
        <label className="grow">
          Ende (inkl.)
          <input type="date" value={f.end} onChange={set('end')} required />
        </label>
      </div>
      <label>
        Umsatzziel (vor Storno)
        <div className="euro-input">
          <input inputMode="decimal" value={f.goal} onChange={set('goal')} />
          <span>€</span>
        </div>
      </label>
      {error && <p className="error">{error}</p>}
      <div className="row gap">
        <span className="grow" />
        {props.onCancel && (
          <button type="button" className="btn" onClick={props.onCancel}>
            Abbrechen
          </button>
        )}
        <button type="submit" className="btn primary">
          {props.submitLabel}
        </button>
      </div>
    </form>
  );
}

export default function PeriodsView({ data, dispatch, today, onDone }: ViewProps & { today: string; onDone: () => void }) {
  const { period: active, personId } = activeContext(data);
  const activePlan = findPlan(data, personId, active.id);
  const [creating, setCreating] = useState(false);

  const latestEnd = data.periods.reduce((m, p) => (p.end > m ? p.end : m), data.periods[0].end);
  const next = nextStandardPeriod(latestEnd);

  const summary = (p: Period) => {
    const plan = findPlan(data, personId, p.id);
    const s = computeStats({ period: p, plan, amounts: entriesInPeriod(data.entries, personId, p), today, averageMode: data.settings.averageMode });
    return s;
  };

  const current = data.periods.filter((p) => p.end >= today).sort((a, b) => a.start.localeCompare(b.start));
  const archive = data.periods.filter((p) => p.end < today).sort((a, b) => b.start.localeCompare(a.start));

  const renderItem = (p: Period) => {
    const s = summary(p);
    return (
      <li key={p.id}>
        <button className={`list-btn period ${p.id === active.id ? 'selected' : ''}`} onClick={() => dispatch({ type: 'setActivePeriod', id: p.id })}>
          <span>
            <strong>{p.name}</strong>
            <span className="muted small">
              {formatDE(p.start)} – {formatDE(p.end)}
            </span>
          </span>
          <span className="right">
            <strong>{formatEUR(s.sum)}</strong>
            <span className="muted small">
              {formatPercent(s.progress)} von {formatEUR(s.goal)}
            </span>
          </span>
        </button>
      </li>
    );
  };

  return (
    <div className="page">
      <h1>Zeiträume</h1>

      <section className="card">
        <h2>Aktiver Zeitraum</h2>
        <PeriodForm
          initial={{ name: active.name, start: active.start, end: active.end, goal: formatNumberDE(activePlan.goal).replace(/\./g, '') }}
          submitLabel="Speichern"
          onSubmit={(f) => {
            dispatch({ type: 'updatePeriod', id: active.id, name: f.name, start: f.start, end: f.end });
            dispatch({ type: 'setGoal', periodId: active.id, personId, goal: f.goal });
            onDone();
          }}
        />
        {data.periods.length > 1 && (
          <button
            className="btn danger small"
            onClick={() => {
              if (confirm(`Zeitraum „${active.name}“ löschen? Die Tageseinträge bleiben erhalten.`)) dispatch({ type: 'deletePeriod', id: active.id });
            }}
          >
            Zeitraum löschen
          </button>
        )}
      </section>

      {creating ? (
        <section className="card">
          <h2>Neuer Zeitraum</h2>
          <PeriodForm
            initial={{ name: suggestName(next.start, next.end), start: next.start, end: next.end, goal: formatNumberDE(activePlan.goal).replace(/\./g, '') }}
            submitLabel="Anlegen"
            onCancel={() => setCreating(false)}
            onSubmit={(f) => {
              dispatch({ type: 'addPeriod', ...f });
              setCreating(false);
            }}
          />
        </section>
      ) : (
        <button className="btn primary block" onClick={() => setCreating(true)}>
          + Neuen Zeitraum anlegen
        </button>
      )}

      <h2>Aktuell &amp; geplant</h2>
      {current.length ? <ul className="list">{current.map(renderItem)}</ul> : <p className="muted">Keine laufenden Zeiträume.</p>}

      <h2>Archiv</h2>
      {archive.length ? <ul className="list">{archive.map(renderItem)}</ul> : <p className="muted">Noch keine abgeschlossenen Zeiträume.</p>}
    </div>
  );
}
