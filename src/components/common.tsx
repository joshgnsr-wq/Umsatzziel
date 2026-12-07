import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatNumberDE, parseAmount } from '../lib/money';
import type { Action } from '../lib/actions';
import type { AppData } from '../lib/model';

export type Dispatch = (a: Action) => void;
export interface ViewProps {
  data: AppData;
  dispatch: Dispatch;
}

export function activeContext(data: AppData) {
  const period = data.periods.find((p) => p.id === data.activePeriodId) ?? data.periods[0];
  const personId = data.activePersonId;
  return { period, personId };
}

/** Kleines modales Eingabefeld für einen Eurobetrag. */
export function AmountDialog(props: {
  title: string;
  subtitle?: string;
  initial: number | null;
  allowDelete?: boolean;
  onSave: (v: number) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [text, setText] = useState(props.initial === null ? '' : formatNumberDE(props.initial).replace(/\./g, ''));
  const [error, setError] = useState('');
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const submit = () => {
    const v = parseAmount(text);
    if (v === null || v < 0) {
      setError('Bitte einen Betrag eingeben, z. B. 450 oder 1.234,50');
      return;
    }
    props.onSave(v);
    props.onClose();
  };
  return (
    <div className="backdrop" onClick={props.onClose}>
      <form
        className="sheet"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h2>{props.title}</h2>
        {props.subtitle && <p className="muted">{props.subtitle}</p>}
        <div className="euro-input">
          <input
            ref={ref}
            inputMode="decimal"
            enterKeyHint="done"
            autoComplete="off"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError('');
            }}
            aria-label="Betrag in Euro"
          />
          <span>€</span>
        </div>
        {error && <p className="error">{error}</p>}
        <div className="row gap">
          {props.allowDelete && props.onDelete && (
            <button
              type="button"
              className="btn danger"
              onClick={() => {
                props.onDelete!();
                props.onClose();
              }}
            >
              Löschen
            </button>
          )}
          <span className="grow" />
          <button type="button" className="btn" onClick={props.onClose}>
            Abbrechen
          </button>
          <button type="submit" className="btn primary">
            Speichern
          </button>
        </div>
      </form>
    </div>
  );
}

export function Segmented<T extends string>(props: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="radiogroup" aria-label={props.label}>
      {props.options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={props.value === o.value} className={props.value === o.value ? 'on' : ''} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Card(props: { children: ReactNode; className?: string; onClick?: () => void }) {
  return (
    <section className={`card ${props.className ?? ''}`} onClick={props.onClick}>
      {props.children}
    </section>
  );
}
