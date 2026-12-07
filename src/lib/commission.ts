import type { CommissionSettings } from './model';

export interface CommissionResult {
  revenue: number;
  /** Umsatz nach Storno */
  afterCancellation: number;
  /** Neu-Provision netto */
  net: number;
  /** Neu-Provision brutto (inkl. USt.) */
  gross: number;
}

/**
 * Umsatz nach Storno = Umsatz × (1 − Storno)
 * Netto             = Umsatz nach Storno × Provisionssatz
 * Brutto            = Netto × (1 + USt.)
 */
export function computeCommission(revenue: number, c: Pick<CommissionSettings, 'cancellationRate' | 'rateNew' | 'vat'>): CommissionResult {
  const afterCancellation = revenue * (1 - c.cancellationRate);
  const net = afterCancellation * c.rateNew;
  const gross = net * (1 + c.vat);
  return { revenue, afterCancellation, net, gross };
}

/**
 * Phase 2 (vorbereitet): Break-even-Umsatz eines Mitarbeiters pro Monat.
 * Wie viel Neu-Umsatz muss er machen, damit meine Netto-Provision daraus
 * seine Lohnkosten deckt?
 *
 *   Umsatz × (1 − Storno) × (Satz Erstjahr + Satz Folgejahr × Folgejahre) = Lohnkosten
 *
 * followUpYears = 0 betrachtet nur das Erstjahr (konservativ).
 */
export function breakEvenRevenue(
  monthlyCost: number,
  c: Pick<CommissionSettings, 'cancellationRate' | 'rateNew' | 'rateFollowUp'>,
  followUpYears = 0,
): number {
  const factor = (1 - c.cancellationRate) * (c.rateNew + c.rateFollowUp * followUpYears);
  return factor > 0 ? monthlyCost / factor : Infinity;
}
