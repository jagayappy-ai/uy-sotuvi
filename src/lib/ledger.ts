import { daysBetween } from "./dates.js";
import type { Installment } from "./schedule.js";

export interface LedgerPayment {
  id: string;
  amount: number;
  date: string;
  createdAt: string;
  cancelled: unknown | null;
}

export interface LedgerRow extends Installment {
  paid: number;
  remaining: number;
}

export interface Ledger {
  rows: LedgerRow[];
  total: number;
  totalPaid: number;
  remaining: number;
  /** Jadvaldan ortiqcha to'langan summa */
  overpaid: number;
  /** Muddati o'tgan, to'lanmagan qism */
  overdueDebt: number;
  /** Eng eski to'lanmagan to'lovdan beri necha kun o'tdi (0 — kechikish yo'q) */
  daysLate: number;
  next: LedgerRow | null;
}

/**
 * To'lovlarni jadvalga taqsimlaydi: bekor qilinganlar hisobga olinmaydi,
 * qolganlari sana tartibida eng eski qarzni birinchi yopadi.
 * Ortiqchasi keyingi oylarga o'tadi.
 */
export function buildLedger(schedule: Installment[], payments: LedgerPayment[], today: string): Ledger {
  const active = payments
    .filter((p) => !p.cancelled)
    .sort((a, b) => (a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date)));
  let pool = active.reduce((s, p) => s + p.amount, 0);
  const totalPaid = pool;

  const rows: LedgerRow[] = [...schedule]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.no - b.no)
    .map((r) => {
      const paid = Math.min(pool, r.amount);
      pool -= paid;
      return { ...r, paid, remaining: r.amount - paid };
    });

  const total = rows.reduce((s, r) => s + r.amount, 0);
  const overdue = rows.filter((r) => r.remaining > 0 && r.dueDate < today);
  const first = overdue[0];
  return {
    rows,
    total,
    totalPaid,
    remaining: Math.max(0, total - totalPaid),
    overpaid: pool,
    overdueDebt: overdue.reduce((s, r) => s + r.remaining, 0),
    daysLate: first ? daysBetween(first.dueDate, today) : 0,
    next: rows.find((r) => r.remaining > 0) ?? null,
  };
}
