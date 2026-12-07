import { useRef, useState } from 'react';
import { exportCSV, exportJSON, importCSV, importJSON } from '../lib/io';
import { formatNumberDE, parseAmount } from '../lib/money';
import { createInitialData, type CommissionSettings } from '../lib/model';
import { todayBerlin } from '../lib/dates';
import { Segmented, type ViewProps } from './common';

async function saveFile(name: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const file = new File([blob], name, { type });
  // iPhone: Teilen-Dialog (in "Dateien" sichern, per Mail senden …)
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] }) && /iPhone|iPad|Android/i.test(navigator.userAgent)) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function PercentField(props: { label: string; value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState(formatNumberDE(props.value * 100).replace(/,00$/, ''));
  const commit = () => {
    const v = parseAmount(text);
    if (v === null || v < 0 || v > 100) {
      setText(formatNumberDE(props.value * 100).replace(/,00$/, ''));
      return;
    }
    props.onChange(v / 100);
  };
  return (
    <label className="pct">
      <span>{props.label}</span>
      <div className="euro-input">
        <input inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()} />
        <span>%</span>
      </div>
    </label>
  );
}

export default function SettingsView({ data, dispatch }: ViewProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const setComm = (patch: Partial<CommissionSettings>) => dispatch({ type: 'setSettings', settings: { commission: { ...data.settings.commission, ...patch } } });
  const stamp = todayBerlin();

  const onImport = async (file: File) => {
    const text = await file.text();
    try {
      if (file.name.toLowerCase().endsWith('.json') || text.trim().startsWith('{')) {
        const imported = importJSON(text);
        if (confirm(`Alle aktuellen Daten durch die Sicherung ersetzen? (${imported.entries.length} Einträge, ${imported.periods.length} Zeiträume)`)) {
          dispatch({ type: 'replaceAll', data: imported });
          setMsg('Sicherung wiederhergestellt.');
        }
      } else {
        const r = importCSV(text, data, data.activePersonId);
        if (!r.entries.length) throw new Error('Keine gültigen Zeilen gefunden (erwartet: Datum;Umsatz).');
        if (confirm(`${r.entries.length} Tageswerte importieren? Vorhandene Werte am selben Tag werden überschrieben.${r.skipped ? ` (${r.skipped} Zeilen übersprungen)` : ''}`)) {
          dispatch({ type: 'importEntries', entries: r.entries });
          setMsg(`${r.entries.length} Tageswerte importiert.`);
        }
      }
    } catch (e) {
      setMsg(`Import fehlgeschlagen: ${(e as Error).message}`);
    }
  };

  return (
    <div className="page">
      <h1>Einstellungen</h1>

      <section className="card">
        <h2>Darstellung</h2>
        <Segmented
          label="Design"
          value={data.settings.theme}
          onChange={(theme) => dispatch({ type: 'setSettings', settings: { theme } })}
          options={[
            { value: 'system', label: 'Automatisch' },
            { value: 'light', label: 'Hell' },
            { value: 'dark', label: 'Dunkel' },
          ]}
        />
      </section>

      <section className="card">
        <h2>Schnitt pro Arbeitstag</h2>
        <Segmented
          label="Schnitt berechnen über"
          value={data.settings.averageMode}
          onChange={(averageMode) => dispatch({ type: 'setSettings', settings: { averageMode } })}
          options={[
            { value: 'elapsed', label: 'Vergangene Arbeitstage' },
            { value: 'entries', label: 'Nur Tage mit Eintrag' },
          ]}
        />
        <p className="hint">
          „Vergangene Arbeitstage“ zählt jeden Arbeitstag bis gestern (heute, sobald eingetragen) – auch ohne Eintrag mit 0 €. „Nur Tage mit Eintrag“ teilt durch die Tage, an denen du etwas eingetragen hast.
        </p>
      </section>

      <section className="card">
        <h2>Provisions-Hochrechnung</h2>
        <div className="pct-grid">
          <PercentField label="Stornoquote" value={data.settings.commission.cancellationRate} onChange={(cancellationRate) => setComm({ cancellationRate })} />
          <PercentField label="Provision Neu" value={data.settings.commission.rateNew} onChange={(rateNew) => setComm({ rateNew })} />
          <PercentField label="Umsatzsteuer" value={data.settings.commission.vat} onChange={(vat) => setComm({ vat })} />
        </div>
        <p className="hint">Netto = Umsatz × (1 − Storno) × Provision · Brutto = Netto × (1 + USt.)</p>
      </section>

      <section className="card">
        <h2>Daten sichern</h2>
        <p className="hint">Alle Daten liegen nur auf diesem Gerät. Sichere sie regelmäßig.</p>
        <div className="row gap wrap">
          <button className="btn" onClick={() => saveFile(`umsatz-ziel-${stamp}.json`, exportJSON(data), 'application/json')}>
            Sicherung (JSON)
          </button>
          <button className="btn" onClick={() => saveFile(`umsatz-ziel-${stamp}.csv`, exportCSV(data), 'text/csv;charset=utf-8')}>
            Excel (CSV)
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            Importieren…
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.csv,application/json,text/csv"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImport(f);
            e.target.value = '';
          }}
        />
        {msg && <p className="hint strong">{msg}</p>}
      </section>

      <section className="card">
        <h2>Aufs iPhone</h2>
        <p className="hint">In Safari öffnen → Teilen-Symbol → „Zum Home-Bildschirm“. Die App läuft danach auch offline.</p>
      </section>

      <section className="card">
        <h2>Zurücksetzen</h2>
        <button
          className="btn danger"
          onClick={() => {
            if (confirm('Wirklich ALLE Daten löschen und neu beginnen? Vorher eine Sicherung exportieren!')) dispatch({ type: 'replaceAll', data: createInitialData() });
          }}
        >
          Alle Daten löschen
        </button>
      </section>
      <p className="fineprint center">Umsatz-Ziel · Daten lokal gespeichert</p>
    </div>
  );
}
