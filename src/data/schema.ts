import { z } from "zod";
import { isValidISODate } from "../lib/dates.js";
import { normalizePhone } from "../lib/phone.js";

export const isoDate = z.string().refine(isValidISODate, "Sana noto'g'ri");
export const timestamp = z.string().refine((s) => !Number.isNaN(Date.parse(s)), "Vaqt noto'g'ri");
export const money = z.number().int("Summa butun so'mda bo'lsin").min(0).max(1_000_000_000_000);
export const positiveMoney = money.refine((n) => n > 0, "Summa 0 dan katta bo'lsin");
const name = z.string().trim().min(2, "Ism juda qisqa").max(80, "Ism juda uzun");
export const phone = z
  .string()
  .transform((s, ctx) => {
    const p = normalizePhone(s);
    if (!p) {
      ctx.addIssue({ code: "custom", message: "Telefon +998 XX XXX XX XX ko'rinishida bo'lsin" });
      return z.NEVER;
    }
    return p;
  });
const id = z.string().min(1).max(64);

export const roleSchema = z.enum(["director", "manager"]);
export type Actor = z.infer<typeof roleSchema>;

export const settingsSchema = z.object({
  firmName: z.string().trim().min(2, "Firma nomi kerak").max(80),
  buildingName: z.string().trim().min(2, "Bino nomi kerak").max(80),
  reserveDays: z.number().int().min(1, "Kamida 1 kun").max(30, "Ko'pi bilan 30 kun"),
  pricePerM2: positiveMoney,
  referralDiscount: money,
  entrances: z.number().int().min(1).max(10).default(2),
  floors: z.number().int().min(1).max(40).default(9),
  perFloor: z.number().int().min(1).max(12).default(4),
});
export type Settings = z.infer<typeof settingsSchema>;

export const buildingSchema = z.object({
  id,
  name: z.string().trim().min(1, "Dom nomi kerak").max(80, "Nom juda uzun"),
  entrances: z.number().int().min(1).max(10),
  floors: z.number().int().min(1).max(40),
  perFloor: z.number().int().min(1).max(12),
});
export type Building = z.infer<typeof buildingSchema>;

export const apartmentSchema = z.object({
  id,
  buildingId: id.default("b1"),
  number: z.number().int().min(1),
  entrance: z.number().int().min(1).max(10),
  floor: z.number().int().min(1).max(40),
  position: z.number().int().min(1).max(12),
  rooms: z.number().int().min(1).max(6),
  area: z.number().positive().max(500),
  customPrice: positiveMoney.nullable(),
  status: z.enum(["free", "reserved", "sold"]),
  reservationId: id.nullable(),
  saleId: id.nullable(),
});
export type Apartment = z.infer<typeof apartmentSchema>;
export type ApartmentStatus = Apartment["status"];

export const reservationSchema = z.object({
  id,
  apartmentId: id,
  clientName: name,
  phone: z.string(),
  createdAt: timestamp,
  expiresAt: timestamp,
  state: z.enum(["active", "expired", "sold", "cancelled"]),
  actor: roleSchema,
});
export type Reservation = z.infer<typeof reservationSchema>;

export const clientSchema = z.object({
  id,
  name,
  phone: z.string(),
  accessCode: z.string().regex(/^[A-Za-z0-9]{32,64}$/),
  referralCode: z.string().regex(/^[A-Z0-9]{6,12}$/),
  createdAt: timestamp,
});
export type Client = z.infer<typeof clientSchema>;

export const installmentSchema = z.object({ no: z.number().int().min(0), dueDate: isoDate, amount: money });

export const saleSchema = z.object({
  id,
  apartmentId: id,
  clientId: id,
  saleDate: isoDate,
  basePrice: positiveMoney,
  discount: money,
  price: positiveMoney,
  downPayment: money,
  months: z.number().int().min(0).max(120),
  schedule: z.array(installmentSchema).min(1),
  referrerClientId: id.nullable(),
  createdAt: timestamp,
  actor: roleSchema,
  cancelled: z.object({ reason: z.string().min(3).max(300), at: timestamp, actor: roleSchema }).nullable().default(null),
});
export type Sale = z.infer<typeof saleSchema>;

export const paymentMethod = z.enum(["cash", "card", "transfer"]);
export type PaymentMethod = z.infer<typeof paymentMethod>;
export const METHOD_LABEL: Record<PaymentMethod, string> = { cash: "Naqd", card: "Karta", transfer: "O'tkazma" };

export const paymentSchema = z.object({
  id,
  saleId: id,
  amount: positiveMoney,
  date: isoDate,
  method: paymentMethod,
  createdAt: timestamp,
  actor: roleSchema,
  cancelled: z.object({ reason: z.string().min(3).max(300), at: timestamp, actor: roleSchema }).nullable(),
});
export type Payment = z.infer<typeof paymentSchema>;

export const PHOTO_DATA_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+$/;
/** Rasm: brauzerdagi data URL yoki serverdagi rasm havolasi. */
export const PHOTO_RE = /^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+\/=]+|\/api\/photo\?id=[0-9a-f-]{36})$/;
export const newsSchema = z.object({
  id,
  date: isoDate,
  floor: z.number().int().min(0).max(40),
  note: z.string().trim().min(3, "Izoh juda qisqa").max(600, "Izoh juda uzun"),
  photo: z.string().max(3_000_000).regex(PHOTO_RE).nullable(),
  createdAt: timestamp,
});
export type News = z.infer<typeof newsSchema>;

export const logActions = [
  "sale", "payment", "payment_cancel", "price_change", "settings",
  "reserve", "reserve_cancel", "reserve_expire", "news", "backup_restore", "demo_reset",
  "structure", "apartment_edit", "client_edit", "sale_cancel",
] as const;
export const logSchema = z.object({
  id,
  at: timestamp,
  actor: z.enum(["director", "manager", "system"]),
  action: z.enum(logActions),
  text: z.string().max(500),
  apartmentId: id.nullable(),
});
export type LogEntry = z.infer<typeof logSchema>;

/** Eski (bitta binoli) ma'lumotni ko'p domli ko'rinishga o'tkazadi. */
function migrateDb(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray((raw as { buildings?: unknown }).buildings)) return raw;
  const st = (raw as { settings?: Partial<Settings> }).settings ?? {};
  return {
    ...raw,
    buildings: [{ id: "b1", name: st.buildingName || "1-dom", entrances: st.entrances ?? 2, floors: st.floors ?? 9, perFloor: st.perFloor ?? 4 }],
  };
}

const dbObject = z
  .object({
    app: z.literal("uy-sotish-namuna"),
    version: z.literal(1),
    settings: settingsSchema,
    buildings: z.array(buildingSchema).min(1, "Kamida bitta dom kerak").max(50),
    apartments: z.array(apartmentSchema).min(1).max(2000),
    reservations: z.array(reservationSchema),
    clients: z.array(clientSchema),
    sales: z.array(saleSchema),
    payments: z.array(paymentSchema),
    news: z.array(newsSchema),
    log: z.array(logSchema),
  })
  .superRefine((db, ctx) => {
    const fail = (message: string) => ctx.addIssue({ code: "custom", message });
    const unique = (label: string, ids: string[]) => {
      if (new Set(ids).size !== ids.length) fail(`${label}: takroriy id`);
    };
    unique("Xonadonlar", db.apartments.map((a) => a.id));
    unique("Mijozlar", db.clients.map((c) => c.id));
    unique("Sotuvlar", db.sales.map((s) => s.id));
    unique("To'lovlar", db.payments.map((p) => p.id));
    // Bitta xonadon faqat bir marta sotiladi (bekor qilingan sotuvlar hisobga olinmaydi)
    unique("Sotuvdagi xonadonlar", db.sales.filter((s) => !s.cancelled).map((s) => s.apartmentId));
    unique("Domlar", db.buildings.map((b) => b.id));
    const bIds = new Set(db.buildings.map((b) => b.id));
    for (const a of db.apartments) if (!bIds.has(a.buildingId)) fail(`${a.number}-xonadon: dom topilmadi`);
    unique("Xonadon raqamlari", db.apartments.map((a) => `${a.buildingId}:${a.number}`));
    unique("Mijoz telefonlari", db.clients.map((c) => c.phone));
    unique("Xaridor kodlari", db.clients.map((c) => c.accessCode));
    const apt = new Map(db.apartments.map((a) => [a.id, a]));
    const clients = new Set(db.clients.map((c) => c.id));
    const sales = new Map(db.sales.map((s) => [s.id, s]));
    for (const s of db.sales) {
      const a = apt.get(s.apartmentId);
      if (!a) fail("Sotuvda mavjud bo'lmagan xonadon");
      else if (s.cancelled) {
        if (a.saleId === s.id) fail(`${a.number}-xonadon bekor qilingan sotuvga bog'langan`);
      } else if (a.status !== "sold" || a.saleId !== s.id) fail(`${a.number}-xonadon holati sotuvga mos emas`);
      if (!clients.has(s.clientId)) fail("Sotuvda mavjud bo'lmagan mijoz");
      if (s.schedule.reduce((t, r) => t + r.amount, 0) !== s.price) fail("Jadval yig'indisi narxga teng emas");
    }
    for (const a of db.apartments) if (a.status === "sold" && !(a.saleId && sales.has(a.saleId) && !sales.get(a.saleId)!.cancelled)) fail(`${a.number}-xonadon: sotuv topilmadi`);
    for (const p of db.payments) if (!sales.has(p.saleId)) fail("To'lov mavjud bo'lmagan sotuvga bog'langan");
  });
export const dbSchema = z.preprocess(migrateDb, dbObject);
export type DB = z.infer<typeof dbObject>;

// ——— Kiritish shakllari ———

export const reserveInput = z.object({
  apartmentId: id,
  clientName: name,
  phone,
  days: z.number().int().min(1, "Kamida 1 kun").max(30, "Ko'pi bilan 30 kun"),
});
export type ReserveInput = z.input<typeof reserveInput>;

export const sellInput = z.object({
  apartmentId: id,
  clientName: name,
  phone,
  downPayment: money,
  months: z.number().int().min(0).max(120, "Ko'pi bilan 120 oy"),
  saleDate: isoDate,
  referralCode: z.string().trim().toUpperCase().max(12).optional(),
  /** Boshlang'ich to'lov shu zahoti olindimi */
  downPaidMethod: paymentMethod.nullable(),
});
export type SellInput = z.input<typeof sellInput>;

export const paymentInput = z.object({
  saleId: id,
  amount: positiveMoney,
  date: isoDate,
  method: paymentMethod,
});
export type PaymentInput = z.input<typeof paymentInput>;

export const cancelReason = z.string().trim().min(3, "Sababini yozing (kamida 3 harf)").max(300);

export const newsInput = z.object({
  date: isoDate,
  floor: z.number().int().min(0).max(40),
  note: z.string().trim().min(3, "Izoh juda qisqa").max(600, "Izoh juda uzun"),
  photo: z.string().max(3_000_000, "Rasm juda katta").regex(PHOTO_RE, "Rasm formati noto'g'ri").nullable(),
});
export type NewsInput = z.input<typeof newsInput>;

export const structureInput = z.object({
  buildingId: id.default("b1"),
  entrances: z.number().int().min(1, "Kamida 1 podyezd").max(10, "Ko'pi bilan 10 podyezd"),
  floors: z.number().int().min(1, "Kamida 1 qavat").max(40, "Ko'pi bilan 40 qavat"),
  perFloor: z.number().int().min(1, "Qavatda kamida 1 xonadon").max(12, "Qavatda ko'pi bilan 12 xonadon"),
});
export type StructureInput = z.input<typeof structureInput>;

export const apartmentEditInput = z.object({
  number: z.number().int().min(1, "Raqam 1 dan boshlanadi").max(99999),
  rooms: z.number().int().min(1, "Kamida 1 xona").max(6, "Ko'pi bilan 6 xona"),
  area: z.number().positive("Maydon 0 dan katta bo'lsin").max(500, "Maydon juda katta"),
});
export type ApartmentEditInput = z.input<typeof apartmentEditInput>;

export const clientEditInput = z.object({ name, phone });
export type ClientEditInput = z.input<typeof clientEditInput>;

export const buildingInput = z.object({
  name: z.string().trim().min(1, "Dom nomini yozing").max(80, "Nom juda uzun"),
  entrances: z.number().int().min(1, "Kamida 1 podyezd").max(10, "Ko'pi bilan 10 podyezd"),
  floors: z.number().int().min(1, "Kamida 1 qavat").max(40, "Ko'pi bilan 40 qavat"),
  perFloor: z.number().int().min(1, "Qavatda kamida 1 xonadon").max(12, "Qavatda ko'pi bilan 12 xonadon"),
});
export type BuildingInput = z.input<typeof buildingInput>;
