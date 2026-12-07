import { useMemo, useState } from 'react';
import type { ChartPoint } from '../lib/calc';
import { formatShortDE, weekdayShortDE } from '../lib/dates';
import { formatEUR, formatEUR0 } from '../lib/money';

const W = 340;
const PAD_L = 4;
const PAD_R = 4;
const LINE_H = 78;
const BAR_H = 32;
const GAP = 6;
const AXIS_H = 14;

function niceMax(v: number): number {
  if (v <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/**
 * Verlauf: oben kumuliertes Ist gegen die Soll-Linie, darunter Tagesumsätze
 * als Balken (eigene Skala, gleiche Zeitachse – keine doppelte Y-Achse).
 */
export default function Chart({ points, today }: { points: ChartPoint[]; today: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const n = points.length;
  const step = (W - PAD_L - PAD_R) / Math.max(n, 1);
  const x = (i: number) => PAD_L + step * (i + 0.5);

  const { maxCum, maxBar } = useMemo(() => {
    let maxCum = 0;
    let maxBar = 0;
    for (const p of points) {
      maxCum = Math.max(maxCum, p.cumPlan, p.cumActual ?? 0);
      maxBar = Math.max(maxBar, p.amount ?? 0);
    }
    return { maxCum: niceMax(maxCum), maxBar: niceMax(maxBar) };
  }, [points]);

  const yL = (v: number) => LINE_H - (v / maxCum) * (LINE_H - 6);
  const barTop = LINE_H + GAP;
  const yB = (v: number) => (v / maxBar) * (BAR_H - 2);

  const planPath = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${yL(p.cumPlan).toFixed(1)}`).join('');
  const actual = points.map((p, i) => ({ p, i })).filter(({ p }) => p.cumActual !== null);
  const actualPath = actual.map(({ p, i }, k) => `${k ? 'L' : 'M'}${x(i).toFixed(1)},${yL(p.cumActual!).toFixed(1)}`).join('');
  const last = actual[actual.length - 1];
  const todayIdx = points.findIndex((p) => p.date === today);

  // Achsenbeschriftung: Monatsanfang + Start/Ende
  const ticks = points
    .map((p, i) => ({ p, i }))
    .filter(({ p, i }) => i === 0 || i === n - 1 || p.date.endsWith('-01') || p.date.endsWith('-16'))
    .filter(({ i }, k, arr) => k === 0 || i - arr[k - 1].i > 4 || i === n - 1);

  const H = LINE_H + GAP + BAR_H + AXIS_H;
  const hp = hover !== null ? points[hover] : null;

  const pick = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect();
    const vx = ((clientX - r.left) / r.width) * W;
    const i = Math.min(n - 1, Math.max(0, Math.floor((vx - PAD_L) / step)));
    setHover(i);
  };

  return (
    <div className="chart">
      <div className="chart-legend" aria-hidden="true">
        <span>
          <i className="sw actual" /> Ist
        </span>
        <span>
          <i className="sw plan" /> Soll
        </span>
        <span>
          <i className="sw bar" /> pro Tag
        </span>
        <span className="chart-max">max {formatEUR0(maxCum)}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label="Verlauf: kumulierter Umsatz gegen Soll-Linie und Tagesumsätze"
        onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
        onPointerLeave={() => setHover(null)}
      >
        {/* Grundlinien */}
        <line className="grid" x1={0} x2={W} y1={LINE_H} y2={LINE_H} />
        <line className="grid faint" x1={0} x2={W} y1={yL(maxCum / 2)} y2={yL(maxCum / 2)} />
        <line className="grid" x1={0} x2={W} y1={barTop + BAR_H} y2={barTop + BAR_H} />
        {/* freie Tage leicht schattiert */}
        {points.map((p, i) =>
          p.workday ? null : <rect key={p.date} className="off" x={x(i) - step / 2} width={step} y={0} height={barTop + BAR_H} />,
        )}
        {todayIdx >= 0 && <line className="today" x1={x(todayIdx)} x2={x(todayIdx)} y1={0} y2={barTop + BAR_H} />}
        <path className="plan" d={planPath} />
        {actualPath && <path className="actual" d={actualPath} />}
        {last && <circle className="actual-dot" cx={x(last.i)} cy={yL(last.p.cumActual!)} r={4} />}
        {/* Balken je Tag */}
        {points.map((p, i) => {
          if (!p.amount) return null;
          const h = Math.max(yB(p.amount), 2);
          const bw = Math.max(step - 2, 1.5);
          const r = Math.min(2, bw / 2);
          const bx = x(i) - bw / 2;
          const by = barTop + BAR_H - h;
          return <path key={p.date} className="bar" d={`M${bx},${barTop + BAR_H}V${by + r}q0,-${r} ${r},-${r}h${bw - 2 * r}q${r},0 ${r},${r}V${barTop + BAR_H}z`} />;
        })}
        {ticks.map(({ p, i }) => (
          <text key={p.date} className="tick" x={x(i)} y={H - 2} textAnchor={i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle'}>
            {formatShortDE(p.date)}
          </text>
        ))}
        {hp && hover !== null && (
          <g>
            <line className="cross" x1={x(hover)} x2={x(hover)} y1={0} y2={barTop + BAR_H} />
            <circle className="plan-dot" cx={x(hover)} cy={yL(hp.cumPlan)} r={3.5} />
            {hp.cumActual !== null && <circle className="actual-dot" cx={x(hover)} cy={yL(hp.cumActual)} r={4} />}
          </g>
        )}
      </svg>
      {hp && (
        <div className="tooltip" style={{ left: `${Math.min(Math.max((x(hover!) / W) * 100, 18), 82)}%` }}>
          <strong>
            {weekdayShortDE(hp.date)} {formatShortDE(hp.date)}
          </strong>
          {!hp.workday && <span className="muted"> · frei</span>}
          <div>Tag: {hp.amount === null ? '–' : formatEUR(hp.amount)}</div>
          <div>Ist: {hp.cumActual === null ? '–' : formatEUR(hp.cumActual)}</div>
          <div>Soll: {formatEUR(hp.cumPlan)}</div>
        </div>
      )}
    </div>
  );
}
