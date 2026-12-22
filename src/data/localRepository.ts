import type { z } from "zod";
import { monthKey, todayISO } from "../lib/dates.js";
import { newAccessCode, newId, newReferralCode } from "../lib/ids.js";
import { buildLedger } from "../lib/ledger.js";
import { apartmentPrice, formatSom } from "../lib/money.js";
import { normalizePhone } from "../lib/phone.js";
import { buildSchedule } from "../lib/schedule.js";
import {
  ConflictError, ForbiddenError, UserError,
  type ApartmentView, type BuyerView, type ClientDetail, type ClientSummary, type Dashboard,
  type BuildingSummary, type Debtor, type ReferralCheck, type Repository, type SaleDetail,
} from "./repository.js";
import {
  apartmentEditInput, buildingInput, clientEditInput, structureInput, cancelReason, dbSchema, METHOD_LABEL, newsInput, paymentInput, reserveInput, sellInput, settingsSchema,
  positiveMoney,
  type Actor, type Apartment, type DB, type LogEntry, type News, type NewsInput, type Payment,
  type PaymentInput, type Reservation, type ReserveInput, type Sale, type SellInput, type Settings,
  type ApartmentEditInput, type Building, type BuildingInput, type ClientEditInput, type StructureInput,
} from "./schema.js";
import { buildApartments, createEmpty, createSeed } from "./seed.js";
import type { KeyValueStore } from "./store.js";

export const STORAGE_KEY = "uy-sotish-namuna:v1";

export class CorruptDataError extends UserError {
  constructor(message: string) {
    super(message);
    this.name = "CorruptDataError";
  }
}

function parse<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input);
  if (!r.success) throw new UserError(r.error.issues[0]?.message ?? "Ma'lumot noto'g'ri");
  return r.data;
}

const ROLE_NAME = { director: "Admin", manager: "Menejer", system: "Tizim" } as const;
export const roleName = (a: LogEntry["actor"]) => ROLE_NAME[a];

function requireDirector(actor: Actor) {
  if (actor !== "director") throw new ForbiddenError("Bu amal faqat direktor uchun");
}

export function priceOf(apt: Apartment, s: Settings): number {
  return apt.customPrice ?? apartmentPrice(apt.area, s.pricePerM2);
}

export class LocalRepository implements Repository {
  constructor(
    private readonly store: KeyValueStore,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  // ——— ichki ———

  private today() {
    return todayISO(this.clock());
  }

  private load(): DB {
    const raw = this.store.get(STORAGE_KEY);
    let db: DB;
    if (raw === null) {
      db = createSeed(this.clock());
      this.save(db);
    } else {
      let json: unknown;
      try {
        json = JSON.parse(raw);
      } catch {
        throw new CorruptDataError("Brauzerda saqlangan ma'lumot o'qilmadi. Zaxiradan tiklang yoki namunani qayta yarating.");
      }
      const r = dbSchema.safeParse(json);
      if (!r.success) throw new CorruptDataError("Brauzerda saqlangan ma'lumot buzilgan. Zaxiradan tiklang yoki namunani qayta yarating.");
      db = r.data;
    }
    if (this.expireReservations(db)) this.save(db);
    return db;
  }

  private save(db: DB) {
    this.store.set(STORAGE_KEY, JSON.stringify(db));
  }

  /** O'zgarish xato bilan tugasa, hech narsa saqlanmaydi. */
  private mutate<T>(fn: (db: DB) => T): T {
    const db = this.load();
    const result = fn(db);
    this.save(db);
    return result;
  }

  private log(db: DB, actor: LogEntry["actor"], action: LogEntry["action"], text: string, apartmentId: string | null = null) {
    db.log.push({ id: newId(), at: this.clock().toISOString(), actor, action, text, apartmentId });
    if (db.log.length > 5000) db.log.splice(0, db.log.length - 5000);
  }

  /** Muddati o'tgan bandlarni bo'shatadi. */
  private expireReservations(db: DB): boolean {
    const now = this.clock().toISOString();
    let changed = false;
    for (const r of db.reservations) {
      if (r.state !== "active" || r.expiresAt > now) continue;
      r.state = "expired";
      changed = true;
      const apt = db.apartments.find((a) => a.id === r.apartmentId);
      if (apt && apt.status === "reserved" && apt.reservationId === r.id) {
        apt.status = "free";
        apt.reservationId = null;
        db.log.push({
          id: newId(), at: r.expiresAt, actor: "system", action: "reserve_expire",
          text: `${apt.number}-xonadon bandi muddati tugadi (${r.clientName}), xonadon bo'shadi`, apartmentId: apt.id,
        });
      }
    }
    return changed;
  }

  private apt(db: DB, id: string): Apartment {
    const a = db.apartments.find((x) => x.id === id);
    if (!a) throw new UserError("Xonadon topilmadi");
    return a;
  }

  private ledgerOf(db: DB, sale: Sale) {
    return buildLedger(sale.schedule, db.payments.filter((p) => p.saleId === sale.id), this.today());
  }

  /** Bekor qilinmagan sotuvlar. */
  private activeSales(db: DB): Sale[] {
    return db.sales.filter((s) => !s.cancelled);
  }

  private debtorsOf(db: DB): Debtor[] {
    const list: Debtor[] = [];
    for (const sale of this.activeSales(db)) {
      const l = this.ledgerOf(db, sale);
      if (l.overdueDebt <= 0) continue;
      const c = db.clients.find((x) => x.id === sale.clientId)!;
      const since = l.rows.find((r) => r.remaining > 0)!.dueDate;
      list.push({
        clientId: c.id, name: c.name, phone: c.phone, apartmentNumber: this.apt(db, sale.apartmentId).number,
        buildingName: this.bName(db, this.apt(db, sale.apartmentId)),
        daysLate: l.daysLate, debt: l.overdueDebt, since,
      });
    }
    return list.sort((a, b) => b.daysLate - a.daysLate || b.debt - a.debt);
  }

  // ——— sozlamalar ———

  async getSettings() {
    return this.load().settings;
  }

  async updateSettings(actor: Actor, input: Settings) {
    requireDirector(actor);
    const next = parse(settingsSchema, input);
    return this.mutate((db) => {
      const prev = db.settings;
      if (prev.pricePerM2 !== next.pricePerM2)
        this.log(db, actor, "price_change", `m² narxi: ${formatSom(prev.pricePerM2)} → ${formatSom(next.pricePerM2)}`);
      if (prev.referralDiscount !== next.referralDiscount)
        this.log(db, actor, "settings", `Tanish chegirmasi: ${formatSom(prev.referralDiscount)} → ${formatSom(next.referralDiscount)}`);
      if (prev.reserveDays !== next.reserveDays)
        this.log(db, actor, "settings", `Band muddati: ${prev.reserveDays} → ${next.reserveDays} kun`);
      if (prev.firmName !== next.firmName || prev.buildingName !== next.buildingName)
        this.log(db, actor, "settings", `Nomlar: ${next.firmName}, ${next.buildingName}`);
      // Bino tuzilishi faqat updateStructure orqali o'zgaradi
      db.settings = { ...next, entrances: prev.entrances, floors: prev.floors, perFloor: prev.perFloor };
      return db.settings;
    });
  }

  // ——— xonadonlar ———

  async listApartments(): Promise<ApartmentView[]> {
    const db = this.load();
    const bName = new Map(db.buildings.map((b) => [b.id, b.name]));
    return db.apartments.map((a) => {
      const sale = a.saleId ? db.sales.find((s) => s.id === a.saleId) ?? null : null;
      const reservation = a.reservationId ? db.reservations.find((r) => r.id === a.reservationId) ?? null : null;
      const client = sale ? db.clients.find((c) => c.id === sale.clientId) ?? null : null;
      return {
        ...a, buildingName: bName.get(a.buildingId) ?? "", price: sale ? sale.price : priceOf(a, db.settings), sale, reservation,
        clientName: client?.name ?? reservation?.clientName ?? null, clientId: client?.id ?? null,
      };
    });
  }

  async getApartmentHistory(apartmentId: string) {
    return this.load().log.filter((l) => l.apartmentId === apartmentId).reverse();
  }

  async setApartmentPrice(actor: Actor, apartmentId: string, price: number | null) {
    requireDirector(actor);
    if (price !== null) parse(positiveMoney, price);
    this.mutate((db) => {
      const a = this.apt(db, apartmentId);
      if (a.status === "sold") throw new ConflictError("Sotilgan xonadon narxini o'zgartirib bo'lmaydi");
      const before = priceOf(a, db.settings);
      a.customPrice = price;
      const after = priceOf(a, db.settings);
      this.log(db, actor, "price_change",
        `${a.number}-xonadon narxi: ${formatSom(before)} → ${formatSom(after)}${price === null ? " (m² narxi bo'yicha)" : ""}`, a.id);
    });
  }

  // ——— band qilish ———

  async reserve(actor: Actor, input: ReserveInput): Promise<Reservation> {
    const v = parse(reserveInput, input);
    return this.mutate((db) => {
      const a = this.apt(db, v.apartmentId);
      if (a.status === "sold") throw new ConflictError(`${a.number}-xonadon allaqachon sotilgan`);
      if (a.status === "reserved") throw new ConflictError(`${a.number}-xonadon boshqa mijozga band qilingan`);
      const now = this.clock();
      const r: Reservation = {
        id: newId(), apartmentId: a.id, clientName: v.clientName, phone: v.phone, createdAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + v.days * 86_400_000).toISOString(), state: "active", actor,
      };
      db.reservations.push(r);
      a.status = "reserved";
      a.reservationId = r.id;
      this.log(db, actor, "reserve", `${a.number}-xonadon ${v.days} kunga band qilindi: ${v.clientName}, ${v.phone}`, a.id);
      return r;
    });
  }

  async cancelReservation(actor: Actor, apartmentId: string) {
    this.mutate((db) => {
      const a = this.apt(db, apartmentId);
      if (a.status !== "reserved") throw new ConflictError("Xonadon band emas");
      const r = db.reservations.find((x) => x.id === a.reservationId);
      if (r) r.state = "cancelled";
      a.status = "free";
      a.reservationId = null;
      this.log(db, actor, "reserve_cancel", `${a.number}-xonadon bandi bekor qilindi${r ? ` (${r.clientName})` : ""}`, a.id);
    });
  }

  // ——— sotuv ———

  private referral(db: DB, code: string, buyerPhone?: string): ReferralCheck {
    const c = code.trim().toUpperCase();
    const ref = db.clients.find((x) => x.referralCode === c);
    if (!ref) return { ok: false, reason: "Bunday tanish kodi topilmadi" };
    const phone = buyerPhone ? normalizePhone(buyerPhone) : null;
    if (phone && phone === ref.phone) return { ok: false, reason: "O'z kodingiz bilan chegirma olib bo'lmaydi" };
    return { ok: true, referrerName: ref.name, discount: db.settings.referralDiscount };
  }

  async checkReferralCode(code: string, buyerPhone?: string) {
    return this.referral(this.load(), code, buyerPhone);
  }

  async sell(actor: Actor, input: SellInput): Promise<Sale> {
    const v = parse(sellInput, input);
    const today = this.today();
    if (v.saleDate > today) throw new UserError("Sotuv sanasi kelajakda bo'lolmaydi");
    return this.mutate((db) => {
      const a = this.apt(db, v.apartmentId);
      if (a.status === "sold") throw new ConflictError(`${a.number}-xonadon allaqachon sotilgan`);
      const reservation = a.status === "reserved" ? db.reservations.find((r) => r.id === a.reservationId) : undefined;
      if (a.status === "reserved" && reservation?.phone !== v.phone)
        throw new ConflictError(`${a.number}-xonadon boshqa mijozga band qilingan. Avval bandni bekor qiling.`);
      if (db.sales.some((s) => s.apartmentId === a.id && !s.cancelled)) throw new ConflictError(`${a.number}-xonadon allaqachon sotilgan`);

      const basePrice = priceOf(a, db.settings);
      let discount = 0;
      let referrerClientId: string | null = null;
      if (v.referralCode) {
        const ref = this.referral(db, v.referralCode, v.phone);
        if (!ref.ok) throw new UserError(ref.reason);
        discount = Math.min(ref.discount, basePrice - 1);
        referrerClientId = db.clients.find((c) => c.referralCode === v.referralCode)!.id;
      }
      const price = basePrice - discount;
      if (v.downPayment > price) throw new UserError("Boshlang'ich to'lov narxdan katta bo'lolmaydi");
      let schedule;
      try {
        schedule = buildSchedule({ price, downPayment: v.downPayment, months: v.months, startDate: v.saleDate });
      } catch (e) {
        throw new UserError((e as Error).message);
      }

      let client = db.clients.find((c) => c.phone === v.phone);
      if (!client) {
        client = {
          id: newId(), name: v.clientName, phone: v.phone, accessCode: newAccessCode(),
          referralCode: newReferralCode(), createdAt: this.clock().toISOString(),
        };
        db.clients.push(client);
      }
      const sale: Sale = {
        id: newId(), apartmentId: a.id, clientId: client.id, saleDate: v.saleDate, basePrice, discount, price,
        downPayment: v.downPayment, months: v.months, schedule, referrerClientId,
        createdAt: this.clock().toISOString(), actor, cancelled: null,
      };
      db.sales.push(sale);
      if (reservation) reservation.state = "sold";
      a.status = "sold";
      a.saleId = sale.id;
      a.reservationId = null;
      this.log(db, actor, "sale",
        `${a.number}-xonadon sotildi: ${client.name}, ${formatSom(price)}${discount ? `, tanish chegirmasi ${formatSom(discount)}` : ""}`, a.id);

      if (v.downPaidMethod && v.downPayment > 0) {
        const p: Payment = {
          id: newId(), saleId: sale.id, amount: v.downPayment, date: v.saleDate, method: v.downPaidMethod,
          createdAt: this.clock().toISOString(), actor, cancelled: null,
        };
        db.payments.push(p);
        this.log(db, actor, "payment", `${a.number}-xonadon, ${client.name}: boshlang'ich to'lov ${formatSom(p.amount)}, ${METHOD_LABEL[p.method].toLowerCase()}`, a.id);
      }
      return sale;
    });
  }

  // ——— mijozlar va to'lovlar ———

  async listClients(): Promise<ClientSummary[]> {
    const db = this.load();
    return db.clients
      .map((client) => {
        const sales = this.activeSales(db).filter((s) => s.clientId === client.id);
        const ledgers = sales.map((s) => this.ledgerOf(db, s));
        return {
          client,
          apartmentNumbers: sales.map((s) => this.apt(db, s.apartmentId).number),
          apartmentLabels: sales.map((s) => { const a = this.apt(db, s.apartmentId); return `${this.bName(db, a)} · №${a.number}`; }),
          totalPaid: ledgers.reduce((t, l) => t + l.totalPaid, 0),
          remaining: ledgers.reduce((t, l) => t + l.remaining, 0),
          overdueDebt: ledgers.reduce((t, l) => t + l.overdueDebt, 0),
          daysLate: Math.max(0, ...ledgers.map((l) => l.daysLate)),
        };
      })
      .sort((a, b) => a.client.name.localeCompare(b.client.name));
  }

  async getClientDetail(clientId: string): Promise<ClientDetail | null> {
    const db = this.load();
    const client = db.clients.find((c) => c.id === clientId);
    if (!client) return null;
    const sales: SaleDetail[] = db.sales
      .filter((s) => s.clientId === clientId)
      .map((sale) => ({
        sale,
        apartment: { ...this.apt(db, sale.apartmentId), buildingName: this.bName(db, this.apt(db, sale.apartmentId)) },
        ledger: this.ledgerOf(db, sale),
        payments: db.payments.filter((p) => p.saleId === sale.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
        referrerName: sale.referrerClientId ? db.clients.find((c) => c.id === sale.referrerClientId)?.name ?? null : null,
      }));
    return { client, sales };
  }

  async addPayment(actor: Actor, input: PaymentInput): Promise<Payment> {
    const v = parse(paymentInput, input);
    if (v.date > this.today()) throw new UserError("To'lov sanasi kelajakda bo'lolmaydi");
    return this.mutate((db) => {
      const sale = db.sales.find((s) => s.id === v.saleId);
      if (!sale) throw new UserError("Sotuv topilmadi");
      if (sale.cancelled) throw new ConflictError("Bu sotuv bekor qilingan, unga to'lov kiritilmaydi");
      const l = this.ledgerOf(db, sale);
      if (v.amount > l.remaining)
        throw new UserError(`Summa qolgan qarzdan ko'p. Qolgan: ${formatSom(l.remaining)}`);
      const p: Payment = { id: newId(), ...v, createdAt: this.clock().toISOString(), actor, cancelled: null };
      db.payments.push(p);
      const a = this.apt(db, sale.apartmentId);
      const c = db.clients.find((x) => x.id === sale.clientId)!;
      this.log(db, actor, "payment", `${a.number}-xonadon, ${c.name}: ${formatSom(p.amount)}, ${METHOD_LABEL[p.method].toLowerCase()}, ${p.date}`, a.id);
      return p;
    });
  }

  async cancelPayment(actor: Actor, paymentId: string, reason: string) {
    const why = parse(cancelReason, reason);
    this.mutate((db) => {
      const p = db.payments.find((x) => x.id === paymentId);
      if (!p) throw new UserError("To'lov topilmadi");
      if (p.cancelled) throw new ConflictError("Bu to'lov allaqachon bekor qilingan");
      p.cancelled = { reason: why, at: this.clock().toISOString(), actor };
      const sale = db.sales.find((s) => s.id === p.saleId)!;
      const a = this.apt(db, sale.apartmentId);
      this.log(db, actor, "payment_cancel", `${a.number}-xonadon: ${formatSom(p.amount)} to'lov bekor qilindi. Sabab: ${why}`, a.id);
    });
  }

  async listDebtors() {
    return this.debtorsOf(this.load());
  }

  async getDashboard(actor: Actor): Promise<Dashboard> {
    requireDirector(actor);
    const db = this.load();
    const today = this.today();
    const month = monthKey(today);
    const sales = this.activeSales(db);
    const saleIds = new Set(sales.map((s) => s.id));
    const active = db.payments.filter((p) => !p.cancelled && saleIds.has(p.saleId));
    let monthPlanned = 0;
    let monthExpected = 0;
    let totalDebt = 0;
    for (const s of sales) {
      const l = this.ledgerOf(db, s);
      totalDebt += l.overdueDebt;
      for (const r of l.rows)
        if (monthKey(r.dueDate) === month) {
          monthPlanned += r.amount;
          monthExpected += r.remaining;
        }
    }
    const todayPays = active.filter((p) => p.date === today);
    const count = (st: Apartment["status"]) => db.apartments.filter((a) => a.status === st).length;
    return {
      today,
      counts: { sold: count("sold"), reserved: count("reserved"), free: count("free"), total: db.apartments.length },
      monthReceived: active.filter((p) => monthKey(p.date) === month).reduce((t, p) => t + p.amount, 0),
      monthPlanned,
      monthExpected,
      totalDebt,
      totalContract: sales.reduce((t, s) => t + s.price, 0),
      totalReceived: active.reduce((t, p) => t + p.amount, 0),
      todaySales: sales
        .filter((s) => s.saleDate === today)
        .map((s) => ({
          apartmentNumber: this.apt(db, s.apartmentId).number,
          buildingName: this.bName(db, this.apt(db, s.apartmentId)),
          clientName: db.clients.find((c) => c.id === s.clientId)!.name,
          price: s.price,
        })),
      todayReceived: todayPays.reduce((t, p) => t + p.amount, 0),
      todayPaymentsCount: todayPays.length,
      debtors: this.debtorsOf(db),
    };
  }

  // ——— qurilish ———

  async listNews(): Promise<News[]> {
    return [...this.load().news].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  }

  async addNews(actor: Actor, input: NewsInput): Promise<News> {
    const v = parse(newsInput, input);
    return this.mutate((db) => {
      const n: News = { id: newId(), ...v, createdAt: this.clock().toISOString() };
      db.news.push(n);
      this.log(db, actor, "news", `Qurilish yangiligi: ${v.floor ? `${v.floor}-qavat, ` : ""}${v.note.slice(0, 80)}`);
      return n;
    });
  }

  // ——— jurnal va xaridor ———

  async listLog(actor: Actor) {
    requireDirector(actor);
    return [...this.load().log].reverse();
  }

  async getBuyerView(accessCode: string): Promise<BuyerView | null> {
    if (!/^[A-Za-z0-9]{32,64}$/.test(accessCode)) return null;
    const db = this.load();
    const client = db.clients.find((c) => c.accessCode === accessCode);
    if (!client) return null;
    const sale = this.activeSales(db).find((s) => s.clientId === client.id) ?? null;
    const apt = sale ? this.apt(db, sale.apartmentId) : null;
    return {
      firmName: db.settings.firmName,
      buildingName: (apt && db.buildings.find((b) => b.id === apt.buildingId)?.name) || db.settings.buildingName,
      clientName: client.name,
      referralCode: client.referralCode,
      referralDiscount: db.settings.referralDiscount,
      apartment: apt ? { buildingId: apt.buildingId, number: apt.number, entrance: apt.entrance, floor: apt.floor, rooms: apt.rooms, area: apt.area } : null,
      price: sale?.price ?? 0,
      ledger: sale ? this.ledgerOf(db, sale) : null,
      payments: sale
        ? db.payments
            .filter((p) => p.saleId === sale.id && !p.cancelled)
            .sort((a, b) => b.date.localeCompare(a.date))
            .map(({ id, amount, date, method }) => ({ id, amount, date, method }))
        : [],
      news: [...db.news].sort((a, b) => b.date.localeCompare(a.date)),
    };
  }

  async getDemoBuyerCode() {
    const db = this.load();
    const sale = [...this.activeSales(db)]
      .filter((s) => s.months > 0 && this.ledgerOf(db, s).overdueDebt === 0)
      .sort((a, b) => a.saleDate.localeCompare(b.saleDate))[Math.floor(db.sales.length / 3)] ?? db.sales[0];
    return sale ? db.clients.find((c) => c.id === sale.clientId)?.accessCode ?? null : null;
  }

  // ——— admin ———

  private bName(db: DB, a: Apartment): string {
    return db.buildings.find((b) => b.id === a.buildingId)?.name ?? "";
  }

  private building(db: DB, id: string): Building {
    const b = db.buildings.find((x) => x.id === id);
    if (!b) throw new UserError("Dom topilmadi");
    return b;
  }

  async listBuildings(): Promise<BuildingSummary[]> {
    const db = this.load();
    return db.buildings.map((b) => {
      const list = db.apartments.filter((a) => a.buildingId === b.id);
      const n = (st: Apartment["status"]) => list.filter((a) => a.status === st).length;
      return { ...b, total: list.length, free: n("free"), reserved: n("reserved"), sold: n("sold") };
    });
  }

  async addBuilding(actor: Actor, input: BuildingInput): Promise<Building> {
    requireDirector(actor);
    const v = parse(buildingInput, input);
    return this.mutate((db) => {
      if (db.buildings.length >= 50) throw new UserError("Ko'pi bilan 50 ta dom");
      if (db.buildings.some((b) => b.name.toLowerCase() === v.name.toLowerCase())) throw new ConflictError(`"${v.name}" nomli dom bor`);
      let i = db.buildings.length + 1;
      while (db.buildings.some((b) => b.id === `b${i}`)) i++;
      const b: Building = { id: `b${i}`, ...v };
      db.buildings.push(b);
      db.apartments.push(...buildApartments(v.entrances, v.floors, v.perFloor, [], b.id));
      this.log(db, actor, "structure", `Yangi dom: ${b.name} — ${v.entrances} podyezd, ${v.floors} qavat, qavatda ${v.perFloor}. ${v.entrances * v.floors * v.perFloor} xonadon.`);
      return b;
    });
  }

  async renameBuilding(actor: Actor, buildingId: string, name: string) {
    requireDirector(actor);
    const v = parse(buildingInput.shape.name, name);
    this.mutate((db) => {
      const b = this.building(db, buildingId);
      if (db.buildings.some((x) => x.id !== b.id && x.name.toLowerCase() === v.toLowerCase())) throw new ConflictError(`"${v}" nomli dom bor`);
      this.log(db, actor, "structure", `Dom nomi: ${b.name} → ${v}`);
      b.name = v;
    });
  }

  async deleteBuilding(actor: Actor, buildingId: string) {
    requireDirector(actor);
    this.mutate((db) => {
      const b = this.building(db, buildingId);
      if (db.buildings.length === 1) throw new ConflictError("Oxirgi domni o'chirib bo'lmaydi");
      const list = db.apartments.filter((a) => a.buildingId === b.id);
      const busy = list.filter((a) => a.status !== "free" || db.sales.some((s) => s.apartmentId === a.id) || db.reservations.some((r) => r.apartmentId === a.id));
      if (busy.length) throw new ConflictError(`O'chirib bo'lmaydi: ${b.name}da ${busy.length} ta xonadon sotilgan, band yoki tarixi bor.`);
      db.apartments = db.apartments.filter((a) => a.buildingId !== b.id);
      db.buildings = db.buildings.filter((x) => x.id !== b.id);
      this.log(db, actor, "structure", `Dom o'chirildi: ${b.name} (${list.length} xonadon)`);
    });
  }

  async updateStructure(actor: Actor, input: StructureInput) {
    requireDirector(actor);
    const v = parse(structureInput, input);
    this.mutate((db) => {
      const bld = this.building(db, v.buildingId);
      const mine = db.apartments.filter((a) => a.buildingId === bld.id);
      const removed = mine.filter((a) => a.entrance > v.entrances || a.floor > v.floors || a.position > v.perFloor);
      const busy = removed.filter((a) => a.status !== "free" || db.sales.some((s) => s.apartmentId === a.id));
      if (busy.length)
        throw new ConflictError(
          `Kamaytirib bo'lmaydi: ${busy.map((a) => `№${a.number}`).slice(0, 8).join(", ")}${busy.length > 8 ? " va boshqalar" : ""} sotilgan, band yoki sotuv tarixi bor.`,
        );
      const prev = `${bld.entrances} podyezd, ${bld.floors} qavat, qavatda ${bld.perFloor}`;
      const rebuilt = buildApartments(v.entrances, v.floors, v.perFloor, mine, bld.id);
      db.apartments = [...db.apartments.filter((a) => a.buildingId !== bld.id), ...rebuilt];
      Object.assign(bld, { entrances: v.entrances, floors: v.floors, perFloor: v.perFloor });
      if (bld.id === "b1") db.settings = { ...db.settings, entrances: v.entrances, floors: v.floors, perFloor: v.perFloor };
      this.log(db, actor, "structure", `${bld.name} tuzilishi: ${prev} → ${v.entrances} podyezd, ${v.floors} qavat, qavatda ${v.perFloor}. Jami ${rebuilt.length} xonadon, raqamlar qayta hisoblandi.`);
    });
  }

  async updateApartment(actor: Actor, apartmentId: string, input: ApartmentEditInput) {
    requireDirector(actor);
    const v = parse(apartmentEditInput, input);
    this.mutate((db) => {
      const a = this.apt(db, apartmentId);
      if (db.apartments.some((x) => x.id !== a.id && x.buildingId === a.buildingId && x.number === v.number)) throw new ConflictError(`№${v.number} raqam boshqa xonadonda bor`);
      const before = `№${a.number}, ${a.rooms} xona, ${a.area} m²`;
      a.number = v.number;
      a.rooms = v.rooms;
      a.area = Math.round(v.area * 100) / 100;
      this.log(db, actor, "apartment_edit", `Xonadon tahrirlandi: ${before} → №${a.number}, ${a.rooms} xona, ${a.area} m²`, a.id);
    });
  }

  async updateClient(actor: Actor, clientId: string, input: ClientEditInput) {
    requireDirector(actor);
    const v = parse(clientEditInput, input);
    this.mutate((db) => {
      const c = db.clients.find((x) => x.id === clientId);
      if (!c) throw new UserError("Mijoz topilmadi");
      if (db.clients.some((x) => x.id !== c.id && x.phone === v.phone)) throw new ConflictError("Bu telefon boshqa mijozda bor");
      const before = `${c.name}, ${c.phone}`;
      c.name = v.name;
      c.phone = v.phone;
      const apt = this.activeSales(db).find((s) => s.clientId === c.id)?.apartmentId ?? null;
      this.log(db, actor, "client_edit", `Mijoz tahrirlandi: ${before} → ${c.name}, ${c.phone}`, apt);
    });
  }

  async cancelSale(actor: Actor, saleId: string, reason: string) {
    requireDirector(actor);
    const why = parse(cancelReason, reason);
    this.mutate((db) => {
      const sale = db.sales.find((s) => s.id === saleId);
      if (!sale) throw new UserError("Sotuv topilmadi");
      if (sale.cancelled) throw new ConflictError("Bu sotuv allaqachon bekor qilingan");
      const paid = this.ledgerOf(db, sale).totalPaid;
      sale.cancelled = { reason: why, at: this.clock().toISOString(), actor };
      const a = this.apt(db, sale.apartmentId);
      a.status = "free";
      a.saleId = null;
      a.reservationId = null;
      const c = db.clients.find((x) => x.id === sale.clientId);
      this.log(db, actor, "sale_cancel",
        `${a.number}-xonadon sotuvi bekor qilindi (${c?.name ?? "?"}). Sabab: ${why}.${paid ? ` Mijoz to'lagan: ${formatSom(paid)}` : ""}`, a.id);
    });
  }

  async startEmpty(actor: Actor) {
    requireDirector(actor);
    const current = this.store.get(STORAGE_KEY);
    let settings: Settings | undefined;
    if (current) {
      try {
        settings = dbSchema.parse(JSON.parse(current)).settings;
      } catch {
        settings = undefined;
      }
    }
    const db = createEmpty(this.clock(), settings);
    this.log(db, actor, "demo_reset", "Barcha ma'lumot tozalandi, bino bo'sh holatda");
    this.save(db);
  }

  // ——— zaxira ———

  async exportBackup(actor: Actor) {
    requireDirector(actor);
    return JSON.stringify(this.load(), null, 2);
  }

  async importBackup(actor: Actor, json: string) {
    requireDirector(actor);
    let data: unknown;
    try {
      data = JSON.parse(json);
    } catch {
      throw new UserError("Fayl JSON emas yoki buzilgan. Eski ma'lumot o'zgarmadi.");
    }
    const r = dbSchema.safeParse(data);
    if (!r.success) {
      const issue = r.error.issues[0];
      throw new UserError(`Fayl bu dasturning zaxirasi emas yoki buzilgan${issue ? ` (${issue.path.join(".") || "fayl"}: ${issue.message})` : ""}. Eski ma'lumot o'zgarmadi.`);
    }
    const db = r.data;
    this.log(db, actor, "backup_restore", "Zaxira nusxadan tiklandi");
    this.save(db);
  }

  async resetDemo(actor: Actor) {
    requireDirector(actor);
    const db = createSeed(this.clock());
    this.log(db, actor, "demo_reset", "Namuna ma'lumoti qayta tiklandi");
    this.save(db);
  }
}
