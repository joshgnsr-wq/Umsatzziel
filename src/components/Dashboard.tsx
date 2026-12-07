import { useMemo, useState } from 'react';
import { chartSeries, computeStats, entriesInPeriod } from '../lib/calc';
import { computeCommission } from '../lib/commission';
import { formatDE, formatShortDE } from '../lib/dates';
import { formatEUR, formatEURSigned, formatPercent } from '../lib/money';
import { findPlan } from '../lib/model';
import { activeContext, AmountDialog, type ViewProps } from './common';
import EntryForm from './EntryForm';
import Chart from './Chart';

export default function Dashboard({ data, dispatch, today, onOpenPeriods }: ViewProps & { today: string; onOpenPeriods: () => void }) {
  const { period, personId } = activeContext(data);
  const plan = findPlan(data, personId, period.id);
  const [goalOpen, setGoalOpen] = useState(false);

  const amounts = useMemo(() => entriesInPeriod(data.entries, personId, period), [data.entries, personId, period]);
  const s = useMemo(
    () => computeStats({ period, plan, amounts, today, averageMode: data.settings.averageMode }),
    [period, plan, amounts, today, data.settings.averageMode],
  );
  const points = useMemo(() => chartSeries({ period, plan, amounts, today }), [period, plan, amounts, today]);
  const c = data.settings.commission;
  const comm = {
    ist: computeCommission(s.sum, c),
    goal: computeCommission(s.goal, c),
    forecast: s.forecast === null ? null : computeCommission(s.forecast, c),
  };
  const ahead = s.planDiff >= 0;

  let needSub: string;
  if (s.status === 'ended') needSub = 'Zeitraum beendet';
  else if (s.dailyNeed === null) needSub = 'keine Arbeitstage mehr übrig';
  else if (s.rest <= 0) needSub = 'Ziel erreicht 🎉';
  else needSub = `pro Arbeitstag · noch ${s.remainingWorkdays} ${s.remainingWorkdays === 1 ? 'Tag' : 'Tage'} ab ${s.remainingFrom === today ? 'heute' : formatShortDE(s.remainingFrom)}`;

  return (
    <div className="dashboard">
      <header className="period-head" onClick={onOpenPeriods}>
        <span className="period-name">{period.name}</span>
        <span className="muted">
          {formatDE(period.start).slice(0, 6)}–{formatDE(period.end)}
        </span>
      </header>

      <EntryForm entries={data.entries} personId={personId} today={today} dispatch={dispatch} />

      <section className="hero" aria-label="Tagesbedarf">
        <div className="hero-label">Tagesbedarf</div>
        <div className="hero-value">{s.dailyNeed === null ? '–' : formatEUR(s.dailyNeed)}</div>
        <div className="hero-sub">{needSub}</div>
      </section>

      <section className="card stand" aria-label="Stand">
        <div className="row between">
          <div>
            <div className="label">Stand</div>
            <div className="value">{formatEUR(s.sum)}</div>
          </div>
          <button className="goal-btn" onClick={() => setGoalOpen(true)} aria-label="Ziel ändern">
            <div className="label">Ziel ✎</div>
            <div className="value">{formatEUR(s.goal)}</div>
          </button>
          <div className="right">
            <div className="label">{s.rest >= 0 ? 'Rest' : 'Über Ziel'}</div>
            <div className="value">{formatEUR(Math.abs(s.rest))}</div>
          </div>
        </div>
        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.progress * 100)}>
          <div className="progress-fill" style={{ width: `${Math.min(s.progress, 1) * 100}%` }} />
          {s.totalWorkdays > 0 && <div className="progress-plan" style={{ left: `${Math.min(s.elapsedWorkdays / s.totalWorkdays, 1) * 100}%` }} title="Soll-Stand" />}
          <span className="progress-text">{formatPercent(s.progress)}</span>
        </div>
      </section>

      <div className="tiles">
        <div className="tile">
          <div className="label">Schnitt / Tag</div>
          <div className="value">{s.average === null ? '–' : formatEUR(s.average)}</div>
          <div className="sub">{data.settings.averageMode === 'entries' ? `${s.entryDays} Tage mit Eintrag` : `${s.elapsedWorkdays} von ${s.totalWorkdays} AT`}</div>
        </div>
        <div className={`tile ${s.elapsedWorkdays === 0 ? '' : ahead ? 'good' : 'bad'}`} title={`Soll bis jetzt: ${formatEUR(s.planToDate)}`}>
          <div className="label">Soll-Ist</div>
          <div className="value">
            {s.elapsedWorkdays === 0 ? '–' : formatEURSigned(s.planDiff)}
          </div>
          <div className="sub">{s.elapsedWorkdays === 0 ? 'noch offen' : ahead ? '▲ vorne' : '▼ hinten'}</div>
        </div>
        <div className="tile">
          <div className="label">Prognose</div>
          <div className="value">{s.forecast === null ? '–' : formatEUR(s.forecast)}</div>
          <div className="sub">{s.forecast === null ? 'bei gleichem Schnitt' : `${formatPercent(s.goal > 0 ? s.forecast / s.goal : 0)} vom Ziel`}</div>
        </div>
      </div>

      <section className="card chart-card" aria-label="Verlauf">
        <Chart points={points} today={today} />
      </section>

      <section className="card commission" aria-label="Provision">
        <table>
          <thead>
            <tr>
              <th>Provision</th>
              <th>Bisher</th>
              <th>Ziel</th>
              <th>Prognose</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>Netto</th>
              <td>{formatEUR(comm.ist.net)}</td>
              <td>{formatEUR(comm.goal.net)}</td>
              <td>{comm.forecast ? formatEUR(comm.forecast.net) : '–'}</td>
            </tr>
            <tr>
              <th>Brutto</th>
              <td>{formatEUR(comm.ist.gross)}</td>
              <td>{formatEUR(comm.goal.gross)}</td>
              <td>{comm.forecast ? formatEUR(comm.forecast.gross) : '–'}</td>
            </tr>
          </tbody>
        </table>
        <p className="fineprint">
          {formatPercent(c.cancellationRate, 1)} Storno · {formatPercent(c.rateNew, 1)} Provision · {formatPercent(c.vat, 0)} USt.
        </p>
      </section>

      {goalOpen && (
        <AmountDialog
          title="Ziel ändern"
          subtitle={`${period.name} – eingetragene Tage bleiben erhalten.`}
          initial={s.goal}
          onSave={(goal) => dispatch({ type: 'setGoal', periodId: period.id, personId, goal })}
          onClose={() => setGoalOpen(false)}
        />
      )}
    </div>
  );
}
