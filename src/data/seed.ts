import { addDays, tashkentDateTime, todayISO } from "../lib/dates.js";
import { apartmentPrice, formatSom, percentOf } from "../lib/money.js";
import { buildSchedule } from "../lib/schedule.js";
import { newAccessCode, newId, newReferralCode } from "../lib/ids.js";
import type { Apartment, Client, DB, LogEntry, News, Payment, PaymentMethod, Reservation, Sale, Settings } from "./schema.js";

/** O'ylab topilgan firma va odamlar. Haqiqiy shaxslarga aloqasi yo'q. */
export const DEMO_SETTINGS: Settings = {
  firmName: "Soy Bo'yi Qurilish (namuna)",
  buildingName: "Chinorzor, 3-bino",
  reserveDays: 3,
  pricePerM2: 7_000_000,
  referralDiscount: 5_000_000,
  entrances: 2,
  floors: 9,
  perFloor: 4,
};

const BUYERS = [
  "Akmal Yusupov", "Dilnoza Karimova", "Sardor Rahimov", "Malika Tursunova", "Jasur Abdullayev",
  "Nodira Saidova", "Bekzod Ergashev", "Gulnora Xolmatova", "Otabek Nazarov", "Shahlo Mirzayeva",
  "Rustam Qodirov", "Zarina Aliyeva", "Farrux Hamidov", "Madina Sobirova", "Sherzod Umarov",
  "Kamola Rasulova", "Ulug'bek Islomov", "Feruza Jo'rayeva", "Doniyor Ismoilov", "Nilufar Xasanova",
  "Aziz Normatov", "Sevara Yo'ldosheva", "Behruz Tojiyev", "Laylo Hakimova", "Islom Sultonov",
  "Munisa Fayzullayeva", "Temur Azimov", "Ozoda Rahmonova", "Javohir Boboyev", "Mohira Valiyeva",
];
const RESERVERS = ["Anvar Po'latov", "Hulkar Ziyoyeva", "Mansur Ahmedov", "Dildora Shokirova", "Elyor Mamatov", "Barno Qosimova"];

const LAYOUT = [
  { rooms: 1, area: 41.6 },
  { rooms: 2, area: 60 },
  { rooms: 3, area: 82.4 },
  { rooms: 2, area: 64.2 },
];

const demoPhone = (n: number) => `+998 00 000 ${String(Math.floor(n / 100)).padStart(2, "0")} ${String(n % 100).padStart(2, "0")}`;

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function firstBuilding(s: Settings) {
  return { id: "b1", name: s.buildingName, entrances: s.entrances, floors: s.floors, perFloor: s.perFloor };
}

/** Xonadon raqami: podyezd bo'yicha ketma-ket, pastki qavatdan yuqoriga. */
export function apartmentNumber(entrance: number, floor: number, position: number, floors: number, perFloor: number): number {
  return (entrance - 1) * floors * perFloor + (floor - 1) * perFloor + position;
}

/**
 * Bino tuzilishiga ko'ra xonadonlar ro'yxati. Mavjud xonadonlar (o'sha podyezd/qavat/o'rinda)
 * barcha ma'lumoti bilan saqlanadi, faqat raqami qayta hisoblanadi.
 */
export function buildApartments(entrances = 2, floors = 9, perFloor = 4, existing: Apartment[] = [], buildingId = "b1"): Apartment[] {
  const key = (e: number, f: number, p: number) => `${e}-${f}-${p}`;
  const old = new Map(existing.map((a) => [key(a.entrance, a.floor, a.position), a]));
  const list: Apartment[] = [];
  for (let entrance = 1; entrance <= entrances; entrance++)
    for (let floor = 1; floor <= floors; floor++)
      for (let position = 1; position <= perFloor; position++) {
        const number = apartmentNumber(entrance, floor, position, floors, perFloor);
        const prev = old.get(key(entrance, floor, position));
        if (prev) {
          list.push({ ...prev, number });
          continue;
        }
        const l = LAYOUT[(position - 1) % LAYOUT.length]!;
        list.push({
          id: buildingId === "b1" ? `apt-${entrance}-${floor}-${position}` : `apt-${buildingId}-${entrance}-${floor}-${position}`, buildingId, number, entrance, floor, position, rooms: l.rooms, area: l.area,
          customPrice: null, status: "free", reservationId: null, saleId: null,
        });
      }
  return list;
}

/** Namunasiz, toza ma'lumot: faqat bino va sozlamalar. */
export function createEmpty(now: Date, settings: Settings = DEMO_SETTINGS): DB {
  return {
    app: "uy-sotish-namuna", version: 1, settings: { ...settings }, buildings: [firstBuilding(settings)],
    apartments: buildApartments(settings.entrances, settings.floors, settings.perFloor),
    reservations: [], clients: [], sales: [], payments: [], news: [],
    log: [{ id: newId(), at: now.toISOString(), actor: "system", action: "demo_reset", text: "Toza ma'lumot bilan boshlandi", apartmentId: null }],
  };
}

/** Bugungi kunga nisbatan sanalar bilan namuna ma'lumoti. */
export function createSeed(now: Date): DB {
  const today = todayISO(now);
  const settings = { ...DEMO_SETTINGS };
  const apartments = buildApartments(settings.entrances, settings.floors, settings.perFloor);
  const rand = rng(7);
  const order = apartments.map((a) => a.id);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const byId = new Map(apartments.map((a) => [a.id, a]));
  const clients: Client[] = [];
  const sales: Sale[] = [];
  const payments: Payment[] = [];
  const reservations: Reservation[] = [];
  const log: LogEntry[] = [];
  const methods: PaymentMethod[] = ["cash", "transfer", "card"];
  const methodLabel = { cash: "naqd", card: "karta", transfer: "o'tkazma" };
  const addLog = (at: string, actor: LogEntry["actor"], action: LogEntry["action"], text: string, apartmentId: string | null) =>
    log.push({ id: newId(), at, actor, action, text, apartmentId });

  BUYERS.forEach((name, i) => {
    clients.push({
      id: newId(), name, phone: demoPhone(i + 1), accessCode: newAccessCode(),
      referralCode: newReferralCode(), createdAt: tashkentDateTime(addDays(today, -(i === 0 ? 0 : 6 + i * 14)), 10),
    });
  });

  // Qarzdorlar: sotuv tartib raqami → oxirgi nechta oyni to'lamagan
  const debtors = new Map<number, number>([[5, 1], [9, 2], [13, 3], [17, 1], [22, 4]]);

  for (let i = 0; i < 30; i++) {
    const apt = byId.get(order[i]!)!;
    const client = clients[i]!;
    const saleDate = addDays(today, -(i === 0 ? 0 : 6 + i * 14));
    const months = [24, 12, 36, 24, 18][i % 5]!;
    const downPct = [30, 40, 30, 50, 35][i % 5]!;
    const basePrice = apartmentPrice(apt.area, settings.pricePerM2);
    const referrer = i === 2 ? clients[20]! : null;
    const discount = referrer ? settings.referralDiscount : 0;
    const price = basePrice - discount;
    const downPayment = percentOf(price, downPct);
    const schedule = buildSchedule({ price, downPayment, months, startDate: saleDate });
    const createdAt = tashkentDateTime(saleDate, 11, 15);
    const sale: Sale = {
      id: newId(), apartmentId: apt.id, clientId: client.id, saleDate, basePrice, discount, price,
      downPayment, months, schedule, referrerClientId: referrer?.id ?? null, createdAt, actor: i % 3 === 0 ? "director" : "manager",
      cancelled: null,
    };
    sales.push(sale);
    apt.status = "sold";
    apt.saleId = sale.id;
    addLog(createdAt, sale.actor, "sale",
      `${apt.number}-xonadon sotildi: ${client.name}, ${formatSom(price)}${discount ? `, tanish chegirmasi ${formatSom(discount)}` : ""}`, apt.id);

    const missed = debtors.get(i) ?? 0;
    const due = schedule.filter((r) => r.dueDate < today || (missed === 0 && r.dueDate <= today));
    const pay = (amount: number, date: string, k: number) => {
      const p: Payment = {
        id: newId(), saleId: sale.id, amount, date, method: methods[k % 3]!,
        createdAt: tashkentDateTime(date, 10 + (k % 7), 5 * (k % 12)), actor: k % 4 === 0 ? "director" : "manager", cancelled: null,
      };
      payments.push(p);
      addLog(p.createdAt, p.actor, "payment", `${apt.number}-xonadon, ${client.name}: ${formatSom(amount)}, ${methodLabel[p.method]}`, apt.id);
      return p;
    };
    due.forEach((r, k) => {
      const isMissed = k >= due.length - missed;
      if (!isMissed) {
        const date = r.no === 0 ? r.dueDate : addDays(r.dueDate, -(k % 3));
        pay(r.amount, date < saleDate ? saleDate : date, i + k);
      } else if (i === 13 && k === due.length - missed) {
        pay(Math.round(r.amount / 2 / 1000) * 1000, addDays(r.dueDate, 2), i + k);
      }
    });

    if (i === 7 && due.length > 1) {
      const last = due[due.length - 1]!;
      const dup = pay(last.amount, last.dueDate, 99);
      dup.cancelled = { reason: "Ikki marta kiritilgan, kassada bitta chek bor", at: tashkentDateTime(last.dueDate, 17, 40), actor: "director" };
      addLog(dup.cancelled.at, "director", "payment_cancel", `${apt.number}-xonadon: ${formatSom(dup.amount)} to'lov bekor qilindi. Sabab: ${dup.cancelled.reason}`, apt.id);
    }
    if (i === 3) {
      const next = schedule.find((r) => r.dueDate > today);
      if (next) pay(next.amount, today, 5);
    }
  }

  for (let j = 0; j < 6; j++) {
    const apt = byId.get(order[30 + j]!)!;
    const created = new Date(now.getTime() - j * 10 * 3600_000);
    const r: Reservation = {
      id: newId(), apartmentId: apt.id, clientName: RESERVERS[j]!, phone: demoPhone(31 + j),
      createdAt: created.toISOString(), expiresAt: new Date(created.getTime() + settings.reserveDays * 86400_000).toISOString(),
      state: "active", actor: "manager",
    };
    reservations.push(r);
    apt.status = "reserved";
    apt.reservationId = r.id;
    addLog(r.createdAt, "manager", "reserve", `${apt.number}-xonadon band qilindi: ${r.clientName}`, apt.id);
  }

  const notes = [
    "Fasad ishlari boshlandi, sharqiy tomondan.",
    "Tom yopildi, issiqlik qatlami yotqizildi.",
    "9-qavat devorlari tiklandi.",
    "8-qavat yopma plitasi quyildi.",
    "Lift shaxtalari tayyor, montaj kutilmoqda.",
    "Elektr kabellari 1–5-qavatlarga tortildi.",
  ];
  const news: News[] = notes.map((note, k) => {
    const date = addDays(today, -7 * k - 1);
    return { id: newId(), date, floor: Math.max(1, 9 - Math.floor(k / 2)), note, photo: null, createdAt: tashkentDateTime(date, 16) };
  });

  addLog(now.toISOString(), "system", "demo_reset", "Namuna ma'lumoti yaratildi", null);
  log.sort((a, b) => a.at.localeCompare(b.at));

  return { app: "uy-sotish-namuna", version: 1, settings, buildings: [firstBuilding(settings)], apartments, reservations, clients, sales, payments, news, log };
}
