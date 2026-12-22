import { addMonthsClamped } from "./dates.js";
import { isMoney } from "./money.js";

export interface Installment {
  /** 0 — boshlang'ich to'lov, 1..n — oylik to'lovlar */
  no: number;
  dueDate: string;
  amount: number;
}

export interface ScheduleInput {
  price: number;
  downPayment: number;
  months: number;
  /** Shartnoma sanasi; oylik to'lovlar shu kundan boshlab har oy. */
  startDate: string;
}

/** Oylik to'lov 1000 so'mgacha pastga yaxlitlanadi, qolgan farq oxirgi oyga qo'shiladi. */
export const ROUND_TO = 1000;

export function buildSchedule({ price, downPayment, months, startDate }: ScheduleInput): Installment[] {
  if (!isMoney(price) || price <= 0) throw new Error("Narx musbat butun son bo'lishi kerak");
  if (!isMoney(downPayment)) throw new Error("Boshlang'ich to'lov butun son bo'lishi kerak");
  if (downPayment > price) throw new Error("Boshlang'ich to'lov narxdan katta bo'lolmaydi");
  const rest = price - downPayment;
  if (!Number.isInteger(months) || months < 0 || months > 120) throw new Error("Oylar soni 0 dan 120 gacha");
  if (rest > 0 && months === 0) throw new Error("Qoldiq bor, oylar sonini kiriting");

  const rows: Installment[] = [];
  if (downPayment > 0 || rest === 0) rows.push({ no: 0, dueDate: startDate, amount: downPayment });
  if (rest === 0) return rows;

  const raw = Math.floor(rest / months);
  const base = raw >= ROUND_TO ? raw - (raw % ROUND_TO) : raw;
  for (let i = 1; i <= months; i++) {
    const amount = i === months ? rest - base * (months - 1) : base;
    rows.push({ no: i, dueDate: addMonthsClamped(startDate, i), amount });
  }
  return rows;
}

export const scheduleTotal = (rows: Installment[]) => rows.reduce((s, r) => s + r.amount, 0);
