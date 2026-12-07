import { useMemo, useState } from 'react';
import { entriesInPeriod, isWorkday, workdaysInPeriod } from '../lib/calc';
import { eachDay, formatDE, monthNameDE, weekday, weekdayShortDE, type ISODate } from '../lib/dates';
import { formatEUR } from '../lib/money';
import { findPlan } from '../lib/model';
import { activeContext, AmountDialog, Segmented, type ViewProps } from './common';

type Mode = 'workdays' | 'amounts';

function compact(v: number): string {
  if (v >= 1000) return `${(v / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })}k`;
  return Math.round(v).toLocaleString('de-DE');
}

export default function CalendarView({ data, dispatch, today }: ViewProps & { today: string }) {
  const { period, personId } = activeContext(data);
  const plan = findPlan(data, personId, period.id);
  const amounts = useMemo(() => entriesInPeriod(data.entries, personId, period), [data.entries, personId, period]);
  const [mode, setMode] = useState<Mode>('workdays');
  const [editDate, setEditDate] = useState<ISODate | null>(null);

  // Monate des Zeitraums, jeweils mit Leerfeldern bis Montag
  const months = useMemo(() => {
    const out: { key: string; title: string; cells: (ISODate | null)[] }[] = [];
    for (const d of eachDay(period.start, period.end)) {
      const key = d.slice(0, 7);
      let m = out[out.length - 1];
      if (!m || m.key !== key) {
        m = { key, title: `${monthNameDE(Number(d.slice(5, 7)))} ${d.slice(0, 4)}`, cells: [] };
        const lead = (weekday(d) + 6) % 7; // Montag = 0
        for (let i = 0; i < lead; i++) m.cells.push(null);
        out.push(m);
      }
      m.cells.push(d);
    }
    return out;
  }, [period.start, period.end]);

  const workdayCount = workdaysInPeriod(period, plan).length;
  const entryList = [...amounts.entries()].sort((a, b) => b[0].localeCompare(a[0]));

  const onTap = (d: ISODate) => {
    if (mode === 'workdays') dispatch({ type: 'toggleWorkday', periodId: period.id, personId, date: d });
    else setEditDate(d);
  };

  return (
    <div className="page">
      <h1>Kalender</h1>
      <p className="muted">
        {period.name} · {formatDE(period.start)} – {formatDE(period.end)} · <strong>{workdayCount} Arbeitstage</strong>
      </p>
      <Segmented
        label="Tippen bewirkt"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'workdays', label: 'Arbeitstag / frei' },
          { value: 'amounts', label: 'Umsatz bearbeiten' },
        ]}
      />
      <p className="hint">{mode === 'workdays' ? 'Tippe auf einen Tag, um ihn als Arbeitstag oder frei zu markieren.' : 'Tippe auf einen Tag, um den Umsatz einzutragen oder zu korrigieren.'}</p>

      {months.map((m) => (
        <section key={m.key} className="month">
          <h2>{m.title}</h2>
          <div className="cal-grid">
            {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((w) => (
              <div key={w} className="cal-wd">
                {w}
              </div>
            ))}
            {m.cells.map((d, i) =>
              d === null ? (
                <div key={`e${i}`} />
              ) : (
                <button
                  key={d}
                  className={`cal-day ${isWorkday(plan, d) ? 'work' : 'free'} ${d === today ? 'today' : ''} ${amounts.has(d) ? 'has' : ''}`}
                  onClick={() => onTap(d)}
                  aria-label={`${weekdayShortDE(d)} ${formatDE(d)}, ${isWorkday(plan, d) ? 'Arbeitstag' : 'frei'}${amounts.has(d) ? `, ${formatEUR(amounts.get(d)!)}` : ''}`}
                >
                  <span className="num">{Number(d.slice(8))}</span>
                  <span className="amt">{amounts.has(d) ? compact(amounts.get(d)!) : isWorkday(plan, d) ? '' : 'frei'}</span>
                </button>
              ),
            )}
          </div>
        </section>
      ))}

      <div className="legend-row">
        <span>
          <i className="sw-day work" /> Arbeitstag
        </span>
        <span>
          <i className="sw-day free" /> frei
        </span>
        <span>
          <i className="sw-day today" /> heute
        </span>
      </div>

      <h2>Einträge</h2>
      {entryList.length === 0 ? (
        <p className="muted">Noch keine Einträge in diesem Zeitraum.</p>
      ) : (
        <ul className="list">
          {entryList.map(([d, v]) => (
            <li key={d}>
              <button className="list-btn" onClick={() => setEditDate(d)}>
                <span>
                  {weekdayShortDE(d)} {formatDE(d)}
                  {!isWorkday(plan, d) && <span className="badge">frei</span>}
                </span>
                <strong>{formatEUR(v)}</strong>
              </button>
            </li>
          ))}
        </ul>
      )}

      {editDate && (
        <AmountDialog
          title={`Umsatz ${weekdayShortDE(editDate)} ${formatDE(editDate)}`}
          initial={amounts.get(editDate) ?? null}
          allowDelete={amounts.has(editDate)}
          onSave={(amount) => dispatch({ type: 'setEntry', personId, date: editDate, amount })}
          onDelete={() => dispatch({ type: 'setEntry', personId, date: editDate, amount: null })}
          onClose={() => setEditDate(null)}
        />
      )}
    </div>
  );
}

