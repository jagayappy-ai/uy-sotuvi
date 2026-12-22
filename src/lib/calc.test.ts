import { describe, expect, it } from "vitest";
import { addMonthsClamped, daysBetween, formatDate } from "./dates.js";
import { buildLedger, type LedgerPayment } from "./ledger.js";
import { apartmentPrice, formatSom, parseSom, percentOf } from "./money.js";
import { buildSchedule, scheduleTotal } from "./schedule.js";

const pay = (id: string, amount: number, date: string, cancelled: unknown = null): LedgerPayment => ({
  id, amount, date, createdAt: `${date}T10:00:00Z`, cancelled,
});

describe("pul va jadval", () => {
  it("topshiriqdagi tekshiruv misoli", () => {
    const price = apartmentPrice(60, 7_000_000);
    expect(price).toBe(420_000_000);
    const down = percentOf(price, 30);
    expect(down).toBe(126_000_000);
    const s = buildSchedule({ price, downPayment: down, months: 24, startDate: "2026-12-16" });
    expect(s).toHaveLength(25);
    expect(s.filter((r) => r.no > 0).every((r) => r.amount === 12_250_000)).toBe(true);
    expect(scheduleTotal(s)).toBe(price);
  });

  it("yaxlitlash farqi oxirgi oyga qo'shiladi, yig'indi aniq teng", () => {
    const s = buildSchedule({ price: 100_000_001, downPayment: 0, months: 3, startDate: "2026-01-10" });
    expect(s.map((r) => r.amount)).toEqual([33_333_000, 33_333_000, 33_334_001]);
    expect(scheduleTotal(s)).toBe(100_000_001);
    for (const months of [1, 7, 11, 13, 17, 36, 60, 120]) {
      const t = buildSchedule({ price: 549_531_777, downPayment: 123_456_789, months, startDate: "2026-03-31" });
      expect(scheduleTotal(t)).toBe(549_531_777);
      expect(t.every((r) => Number.isInteger(r.amount) && r.amount >= 0)).toBe(true);
    }
  });

  it("noto'g'ri kiritishni rad etadi", () => {
    expect(() => buildSchedule({ price: 100, downPayment: 200, months: 2, startDate: "2026-01-01" })).toThrow();
    expect(() => buildSchedule({ price: 100.5, downPayment: 0, months: 2, startDate: "2026-01-01" })).toThrow();
    expect(() => buildSchedule({ price: 100, downPayment: 0, months: 0, startDate: "2026-01-01" })).toThrow();
  });

  it("ko'rinish: 12 250 000 so'm", () => {
    expect(formatSom(12_250_000).replace(/ /g, " ")).toBe("12 250 000 so'm");
    expect(parseSom("12 250 000")).toBe(12_250_000);
    expect(parseSom("12,5")).toBeNull();
    expect(formatDate("2026-12-16")).toBe("16.12.2026");
  });
});

describe("oy oxiri sanalari", () => {
  it("31-sanada boshlangan jadval qisqa oylarda oxirgi kunga tushadi", () => {
    const s = buildSchedule({ price: 1_200_000, downPayment: 0, months: 6, startDate: "2027-01-31" });
    expect(s.map((r) => r.dueDate)).toEqual([
      "2027-02-28", "2027-03-31", "2027-04-30", "2027-05-31", "2027-06-30", "2027-07-31",
    ]);
  });
  it("kabisa yili va yil almashishi", () => {
    expect(addMonthsClamped("2027-12-31", 2)).toBe("2028-02-29");
    expect(addMonthsClamped("2026-11-30", 3)).toBe("2027-02-28");
    expect(addMonthsClamped("2026-12-16", 1)).toBe("2027-01-16");
  });
});

describe("to'lov taqsimoti", () => {
  const schedule = buildSchedule({ price: 4_000_000, downPayment: 1_000_000, months: 3, startDate: "2026-01-15" });
  // 0: 15.01 1 000 000 · 1: 15.02 · 2: 15.03 · 3: 15.04 (har biri 1 000 000)

  it("qisman to'lov avval eng eski qarzni yopadi", () => {
    const l = buildLedger(schedule, [pay("a", 1_000_000, "2026-01-15"), pay("b", 400_000, "2026-03-20")], "2026-03-20");
    expect(l.rows.map((r) => r.paid)).toEqual([1_000_000, 400_000, 0, 0]);
    expect(l.overdueDebt).toBe(1_600_000);
    expect(l.remaining).toBe(2_600_000);
  });

  it("ortiqcha to'lov keyingi oylarga o'tadi", () => {
    const l = buildLedger(schedule, [pay("a", 2_500_000, "2026-01-15")], "2026-02-01");
    expect(l.rows.map((r) => r.remaining)).toEqual([0, 0, 500_000, 1_000_000]);
    expect(l.overdueDebt).toBe(0);
    expect(l.next?.no).toBe(2);
  });

  it("jadvaldan ortig'i alohida ko'rsatiladi", () => {
    const l = buildLedger(schedule, [pay("a", 4_300_000, "2026-01-15")], "2026-02-01");
    expect(l.overpaid).toBe(300_000);
    expect(l.remaining).toBe(0);
  });

  it("bekor qilingan to'lov hisobga olinmaydi", () => {
    const l = buildLedger(schedule, [pay("a", 1_000_000, "2026-01-15"), pay("b", 1_000_000, "2026-02-15", { reason: "xato" })], "2026-02-20");
    expect(l.totalPaid).toBe(1_000_000);
    expect(l.overdueDebt).toBe(1_000_000);
  });

  it("kechikkan kunlar eng eski to'lanmagan sanadan sanaladi", () => {
    const l = buildLedger(schedule, [pay("a", 1_000_000, "2026-01-15")], "2026-03-20");
    expect(l.daysLate).toBe(daysBetween("2026-02-15", "2026-03-20"));
    expect(l.daysLate).toBe(33);
    expect(buildLedger(schedule, [pay("a", 1_000_000, "2026-01-15")], "2026-02-15").daysLate).toBe(0);
  });
});
