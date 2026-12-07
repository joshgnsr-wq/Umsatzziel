const eur = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const eur0 = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const num2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 1.234,56 € (Intl verwendet ein geschütztes Leerzeichen vor dem €). */
export function formatEUR(v: number): string {
  return eur.format(round2(v));
}
/** 1.235 € – nur für Achsenbeschriftungen. */
export function formatEUR0(v: number): string {
  return eur0.format(v);
}
/** 1.234,56 (ohne Währungszeichen, z. B. für CSV/Eingabefelder) */
export function formatNumberDE(v: number): string {
  return num2.format(round2(v));
}
/** Vorzeichen immer zeigen: +1.234,56 € / −1.234,56 € */
export function formatEURSigned(v: number): string {
  const r = round2(v);
  if (r === 0) return formatEUR(0);
  return (r > 0 ? '+' : '−') + formatEUR(Math.abs(r));
}

export function formatPercent(v: number, digits = 0): string {
  return new Intl.NumberFormat('de-DE', {
    style: 'percent',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(v);
}

export function round2(v: number): number {
  return Math.round((v + Number.EPSILON) * 100) / 100;
}

/**
 * Liest einen Betrag in deutscher oder englischer Schreibweise:
 * "1234", "1234,5", "1.234,56", "1234.56", "1.234", "1 234,56 €".
 * Gibt null zurück, wenn nichts Sinnvolles erkannt wird.
 */
export function parseAmount(input: string): number | null {
  let s = input.replace(/[€\s\u00a0]/g, '').trim();
  if (!s) return null;
  let negative = false;
  if (/^[-−]/.test(s)) {
    negative = true;
    s = s.slice(1);
  }
  if (s.includes(',')) {
    // deutsch: Punkte sind Tausendertrennzeichen
    if (!/^\d{1,3}(\.\d{3})*(,\d*)?$|^\d+(,\d*)?$/.test(s)) return null;
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    // "1.234" oder "12.345.678" → Tausendertrennzeichen
    s = s.replace(/\./g, '');
  } else if (!/^\d+(\.\d*)?$|^\.\d+$/.test(s)) {
    return null;
  }
  const v = Number(s);
  if (!Number.isFinite(v)) return null;
  return round2(negative ? -v : v);
}
