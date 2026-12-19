import type { Ledger } from "../lib/ledger";
import type {
  Actor, Apartment, Client, LogEntry, News, NewsInput, Payment, PaymentInput,
  ReserveInput, Reservation, Sale, SellInput, Settings,
} from "./schema";

/** Foydalanuvchiga ko'rsatsa bo'ladigan xato (masalan, "xonadon band"). */
export class UserError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserError";
  }
}
export class ConflictError extends UserError {}
export class ForbiddenError extends UserError {}

export interface ApartmentView extends Apartment {
  price: number;
  reservation: Reservation | null;
  sale: Sale | null;
  clientName: string | null;
  clientId: string | null;
}

export interface ClientSummary {
  client: Client;
  apartmentNumbers: number[];
  totalPaid: number;
  remaining: number;
  overdueDebt: number;
  daysLate: number;
}

export interface SaleDetail {
  sale: Sale;
  apartment: Apartment;
  ledger: Ledger;
  payments: Payment[];
  referrerName: string | null;
}

export interface ClientDetail {
  client: Client;
  sales: SaleDetail[];
}

export interface Debtor {
  clientId: string;
  name: string;
  phone: string;
  apartmentNumber: number;
  daysLate: number;
  debt: number;
  since: string;
}

export interface Dashboard {
  today: string;
  counts: { sold: number; reserved: number; free: number; total: number };
  monthReceived: number;
  monthPlanned: number;
  monthExpected: number;
  totalDebt: number;
  totalContract: number;
  totalReceived: number;
  todaySales: { apartmentNumber: number; clientName: string; price: number }[];
  todayReceived: number;
  todayPaymentsCount: number;
  debtors: Debtor[];
}

export interface BuyerView {
  firmName: string;
  buildingName: string;
  clientName: string;
  referralCode: string;
  referralDiscount: number;
  apartment: Pick<Apartment, "number" | "entrance" | "floor" | "rooms" | "area"> | null;
  price: number;
  ledger: Ledger | null;
  payments: Pick<Payment, "id" | "amount" | "date" | "method">[];
  news: News[];
}

export type ReferralCheck =
  | { ok: true; referrerName: string; discount: number }
  | { ok: false; reason: string };

/**
 * Sahifalar faqat shu interfeys orqali ishlaydi.
 * Supabase'ga o'tganda shu interfeysning yangi amalga oshirilishi yoziladi.
 */
export interface Repository {
  getSettings(): Promise<Settings>;
  updateSettings(actor: Actor, input: Settings): Promise<Settings>;

  listApartments(): Promise<ApartmentView[]>;
  getApartmentHistory(apartmentId: string): Promise<LogEntry[]>;
  setApartmentPrice(actor: Actor, apartmentId: string, price: number | null): Promise<void>;

  reserve(actor: Actor, input: ReserveInput): Promise<Reservation>;
  cancelReservation(actor: Actor, apartmentId: string): Promise<void>;

  checkReferralCode(code: string, buyerPhone?: string): Promise<ReferralCheck>;
  sell(actor: Actor, input: SellInput): Promise<Sale>;

  listClients(): Promise<ClientSummary[]>;
  getClientDetail(clientId: string): Promise<ClientDetail | null>;
  addPayment(actor: Actor, input: PaymentInput): Promise<Payment>;
  cancelPayment(actor: Actor, paymentId: string, reason: string): Promise<void>;
  listDebtors(): Promise<Debtor[]>;
  getDashboard(actor: Actor): Promise<Dashboard>;

  listNews(): Promise<News[]>;
  addNews(actor: Actor, input: NewsInput): Promise<News>;

  listLog(actor: Actor): Promise<LogEntry[]>;
  getBuyerView(accessCode: string): Promise<BuyerView | null>;
  getDemoBuyerCode(): Promise<string | null>;

  exportBackup(actor: Actor): Promise<string>;
  importBackup(actor: Actor, json: string): Promise<void>;
  resetDemo(actor: Actor): Promise<void>;
}
